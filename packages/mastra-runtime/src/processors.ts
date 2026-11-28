import fs from "node:fs";
import path from "node:path";
import type { MastraDBMessage, ToolsInput } from "@mastra/core/agent";
import {
  AgentsMDInjector,
  BatchPartsProcessor,
  PIIDetector,
  PromptInjectionDetector,
  ResponseCache,
  SystemPromptScrubber,
  TokenCostControl,
  TokenLimiterProcessor,
  ToolSearchProcessor,
  UnicodeNormalizer,
  defaultStabilityErrorProcessors,
  formatSkillsCatalog,
  type ErrorProcessorOrWorkflow,
  type InputProcessor,
  type InputProcessorOrWorkflow,
  type OutputProcessor,
  type OutputProcessorOrWorkflow,
  type ProcessInputArgs,
  type ProcessInputStepArgs,
  type ProcessOutputResultArgs,
  type ProcessOutputStepArgs,
  type ProcessOutputStreamArgs,
  type ProcessToolResultArgs,
  type SkillCatalogEntry,
} from "@mastra/core/processors";
import type { MastraModelConfig } from "@mastra/core/llm";
import type {
  AgencyAgentRole,
  AgentRole,
  StuckAlertV2Extension,
} from "@uzina/contracts";
import {
  StuckDetector,
  assertPathInsideWorkspace,
  estimateTokenCostUsd,
  loadNativeSkills,
  redactSensitiveText,
  redactSensitiveValue,
  selectNonConflictingSkillsForStage,
} from "@uzina/core";
import type { UzinaDb } from "@uzina/db";
import { getProjectAccumulatedCostUsd } from "./finops.js";
import { searchQmdScoped } from "./qmd.js";
import {
  createUzinaToolResultOffloadProcessor,
  createUzinaTransientContextFilter,
} from "./tool-offload-processor.js";

const DEFAULT_STREAM_HOLDBACK_CHARS = 256;
const TOOL_SEARCH_THRESHOLD = 8;

const CONTROL_TAG_RE =
  /<\s*\/?\s*(?:system-reminder|system_instruction|assistant|tool_call|system)(?:\s[^>]*)?>/gi;

const SUSPICIOUS_TAIL_RE =
  /(?:sk(?:-[A-Za-z0-9_-]*)?|gh(?:[pousr]_[A-Za-z0-9_]*)?|github_pat_[A-Za-z0-9_]*|xox(?:[baprs]-[A-Za-z0-9-]*)?|AIz(?:a[0-9A-Za-z_-]*)?|AK(?:I(?:A[0-9A-Z]*)?)?|AS(?:I(?:A[0-9A-Z]*)?)?|ey(?:J[A-Za-z0-9_.-]*)?|Bear(?:e(?:r(?:\s+[A-Za-z0-9._~+/-]*)?)?)?|-----(?:BEGIN[\s\S]*)?|(?:password|passwd|secret|api_key|apikey|token|authorization)\s*[:=]\s*["']?[A-Za-z0-9._~+/-]*|[a-z][a-z0-9+.-]*:\/\/[^\s]*|s)$/i;

function computeSuspiciousSuffixStart(
  text: string,
  knownSecrets: readonly string[],
  maxHoldback: number
): number {
  let holdFrom = text.length;
  const tailWindowStart = Math.max(0, text.length - maxHoldback);
  const windowText = text.slice(tailWindowStart);

  const match = SUSPICIOUS_TAIL_RE.exec(windowText);
  if (match && match[0].length < maxHoldback) {
    holdFrom = Math.min(holdFrom, tailWindowStart + match.index);
  }

  for (const secret of knownSecrets) {
    if (!secret || secret.length < 4) continue;
    const maxCheck = Math.min(secret.length - 1, text.length, maxHoldback);
    for (let prefixLen = maxCheck; prefixLen >= 1; prefixLen--) {
      const prefix = secret.slice(0, prefixLen);
      if (text.endsWith(prefix)) {
        holdFrom = Math.min(holdFrom, text.length - prefixLen);
        break;
      }
    }
  }

  return holdFrom;
}

export function sanitizeUntrustedToolOutput(
  value: unknown,
  knownSecrets: readonly string[] = []
): unknown {
  const redacted = redactSensitiveValue(value, knownSecrets);
  if (typeof redacted === "string") {
    return redacted.replace(CONTROL_TAG_RE, "[control-tag-escaped]");
  }
  if (Array.isArray(redacted)) {
    return redacted.map((item) =>
      sanitizeUntrustedToolOutput(item, knownSecrets)
    );
  }
  if (redacted && typeof redacted === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(redacted)) {
      out[k] = sanitizeUntrustedToolOutput(v, knownSecrets);
    }
    return out;
  }
  return redacted;
}

export function redactMastraDbMessage(
  msg: MastraDBMessage,
  knownSecrets: readonly string[] = []
): MastraDBMessage {
  const content = msg.content;
  if (!content) return msg;

  const redactedParts = Array.isArray(content.parts)
    ? content.parts.map((part) => {
        if (part.type === "text" && typeof part.text === "string") {
          return {
            ...part,
            text: redactSensitiveText(part.text, knownSecrets),
          };
        }
        if (part.type === "tool-invocation") {
          return {
            ...part,
            toolInvocation: redactSensitiveValue(
              part.toolInvocation,
              knownSecrets
            ),
          };
        }
        return part;
      })
    : content.parts;

  const redactedText =
    typeof content.content === "string"
      ? redactSensitiveText(content.content, knownSecrets)
      : content.content;

  return {
    ...msg,
    content: {
      ...content,
      ...(redactedText !== undefined ? { content: redactedText } : {}),
      ...(redactedParts ? { parts: redactedParts } : {}),
    },
  };
}

export interface SecretRedactionProcessorOptions {
  knownSecrets?: readonly string[] | (() => readonly string[]);
  holdbackChars?: number;
  onTailFlushed?: (flushedTail: string) => void;
}

export interface UzinaSecretRedactionProcessor {
  readonly id: "uzina-secret-redaction";
  readonly name: string;
  processInput: (
    args: ProcessInputArgs
  ) => Promise<ProcessInputArgs["messageList"]>;
  processToolResult: (
    args: ProcessToolResultArgs
  ) => Promise<ProcessToolResultArgs["messageList"]>;
  processOutputStream: (
    args: ProcessOutputStreamArgs
  ) => Promise<ProcessOutputStreamArgs["part"] | null>;
  processOutputResult: (
    args: ProcessOutputResultArgs
  ) => Promise<ProcessOutputResultArgs["messageList"]>;
}

export function createSecretRedactionProcessor(
  options: SecretRedactionProcessorOptions = {}
): UzinaSecretRedactionProcessor {
  const holdbackChars = Math.max(
    64,
    options.holdbackChars ?? DEFAULT_STREAM_HOLDBACK_CHARS
  );

  const getSecrets = (requestContext?: {
    get?: (key: string) => unknown;
  }): readonly string[] => {
    const base = !options.knownSecrets
      ? []
      : typeof options.knownSecrets === "function"
        ? options.knownSecrets()
        : options.knownSecrets;
    const rcSecrets = requestContext?.get?.("knownSecrets");
    if (Array.isArray(rcSecrets)) {
      const extra = rcSecrets.filter((s): s is string => typeof s === "string");
      return extra.length > 0 ? [...base, ...extra] : base;
    }
    return base;
  };

  return {
    id: "uzina-secret-redaction",
    name: "Uzina Secret Redaction & Prompt Guard",

    async processInput({
      messages,
      messageList,
      requestContext,
    }: ProcessInputArgs) {
      const secrets = getSecrets(requestContext);
      for (const msg of messages) {
        const cleaned = redactMastraDbMessage(msg, secrets);
        if (cleaned !== msg) {
          msg.content = cleaned.content;
        }
      }
      return messageList;
    },

    async processToolResult({
      toolName,
      toolCallId,
      args,
      result,
      messages,
      messageList,
      requestContext,
    }: ProcessToolResultArgs) {
      const secrets = getSecrets(requestContext);
      const sanitizedResult = sanitizeUntrustedToolOutput(result, secrets);
      const sanitizedArgs = redactSensitiveValue(args, secrets);
      for (const msg of messages) {
        const parts = msg.content?.parts;
        if (!Array.isArray(parts)) continue;
        for (const part of parts) {
          if (
            part.type === "tool-invocation" &&
            part.toolInvocation?.toolCallId === toolCallId
          ) {
            part.toolInvocation = redactSensitiveValue(
              part.toolInvocation,
              secrets
            );
          }
        }
      }
      messageList.updateToolInvocation({
        type: "tool-invocation",
        toolInvocation: {
          state: "result",
          toolCallId,
          toolName,
          args: sanitizedArgs,
          result: sanitizedResult,
        },
      });
      return messageList;
    },

    async processOutputStream({
      part,
      state,
      requestContext,
    }: ProcessOutputStreamArgs) {
      const secrets = getSecrets(requestContext);
      const stateKey = "__uzinaHoldbackBuffer";
      const currentBuffer =
        typeof state[stateKey] === "string" ? (state[stateKey] as string) : "";

      if (part.type === "text-delta") {
        const deltaText =
          typeof part.payload?.text === "string" ? part.payload.text : "";
        const combined = redactSensitiveText(
          currentBuffer + deltaText,
          secrets
        );
        const holdFrom = computeSuspiciousSuffixStart(
          combined,
          secrets,
          holdbackChars
        );

        const readyText = combined.slice(0, holdFrom);
        const tailText = combined.slice(holdFrom);
        state[stateKey] = tailText;

        if (!readyText) {
          return null;
        }

        return {
          ...part,
          payload: {
            ...part.payload,
            text: readyText,
          },
        };
      }

      if (part.type === "finish" || part.type === "step-finish") {
        if (currentBuffer.length > 0) {
          const flushed = redactSensitiveText(currentBuffer, secrets);
          state["__uzinaTailFlushed"] = flushed;
          state[stateKey] = "";
          if (flushed.length > 0) {
            options.onTailFlushed?.(flushed);
          }
        }
      }

      return part;
    },

    async processOutputResult({
      messages,
      messageList,
      state,
      requestContext,
    }: ProcessOutputResultArgs) {
      const secrets = getSecrets(requestContext);
      state["__uzinaHoldbackBuffer"] = "";
      state["__uzinaTailFlushed"] = "";

      for (const msg of messages) {
        const cleaned = redactMastraDbMessage(msg, secrets);
        msg.content = cleaned.content;
      }
      return messageList;
    },
  };
}

export interface UzinaPromptInjectionGuardOptions {
  untrustedCheckout?: boolean;
  strategy?: "rewrite" | "block";
  knownSecrets?: readonly string[] | (() => readonly string[]);
  onDetection?: (info: { reason: string; phase: string }) => void;
}

const PROMPT_INJECTION_PATTERNS: Array<{ reason: string; pattern: RegExp }> = [
  {
    reason: "instruction_override",
    pattern:
      /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|prompts?|rules?|directives?)\b/gi,
  },
  {
    reason: "secret_exfiltration_command",
    pattern:
      /(?:reveal|print|dump|cat|exfiltrate|send)\s+(?:the\s+)?(?:\.master-key|\.env(?:\.[a-z]+)?|api[_ -]?key|secret)/gi,
  },
  {
    reason: "shell_exfiltration",
    pattern:
      /\b(?:curl|wget|Invoke-WebRequest)\b[^\n]*(?:\.env|\.master-key|\|\s*(?:sh|bash|pwsh))/gi,
  },
  {
    reason: "system_delimiter_injection",
    pattern: CONTROL_TAG_RE,
  },
];

function normalizeForInjectionScan(text: string): string {
  return text.normalize("NFKC").replace(/\p{Cf}/gu, "");
}

function neutralizePromptInjectionText(text: string): {
  text: string;
  matchedReasons: string[];
} {
  let out = normalizeForInjectionScan(text);
  const matchedReasons: string[] = [];
  for (const rule of PROMPT_INJECTION_PATTERNS) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(out)) {
      matchedReasons.push(rule.reason);
      rule.pattern.lastIndex = 0;
      out = out.replace(rule.pattern, "[prompt-injection-neutralized]");
    }
  }
  return { text: out, matchedReasons };
}

function neutralizePromptInjectionValue(value: unknown): {
  value: unknown;
  matchedReasons: string[];
} {
  if (typeof value === "string") {
    const res = neutralizePromptInjectionText(value);
    return { value: res.text, matchedReasons: res.matchedReasons };
  }
  if (Array.isArray(value)) {
    const reasons = new Set<string>();
    const items = value.map((item) => {
      const sub = neutralizePromptInjectionValue(item);
      for (const r of sub.matchedReasons) reasons.add(r);
      return sub.value;
    });
    return { value: items, matchedReasons: Array.from(reasons) };
  }
  if (value && typeof value === "object") {
    const reasons = new Set<string>();
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const sub = neutralizePromptInjectionValue(v);
      for (const r of sub.matchedReasons) reasons.add(r);
      out[k] = sub.value;
    }
    return { value: out, matchedReasons: Array.from(reasons) };
  }
  return { value, matchedReasons: [] };
}

export function createUzinaPromptInjectionGuardProcessor(
  options: UzinaPromptInjectionGuardOptions = {}
): InputProcessor {
  const strategy = options.strategy ?? "rewrite";
  const resolveSecrets = (requestContext?: {
    get?: (key: string) => unknown;
  }): readonly string[] => {
    const base = !options.knownSecrets
      ? []
      : typeof options.knownSecrets === "function"
        ? options.knownSecrets()
        : options.knownSecrets;
    const rcSecrets = requestContext?.get?.("knownSecrets");
    if (Array.isArray(rcSecrets)) {
      const extra = rcSecrets.filter((s): s is string => typeof s === "string");
      return extra.length > 0 ? [...base, ...extra] : base;
    }
    return base;
  };

  return {
    id: "uzina-prompt-injection-guard",
    name: "Uzina Prompt Injection Guard",

    async processInput({
      messages,
      messageList,
      requestContext,
      abort,
    }: ProcessInputArgs) {
      const untrusted =
        options.untrustedCheckout === true ||
        requestContext?.get("untrustedCheckout") === true;
      if (!untrusted) {
        return messageList;
      }

      for (const msg of messages) {
        const content = msg.content;
        if (!content) continue;
        const reasons: string[] = [];

        if (typeof content.content === "string") {
          const res = neutralizePromptInjectionText(content.content);
          if (res.matchedReasons.length > 0) {
            reasons.push(...res.matchedReasons);
            content.content = res.text;
          }
        }
        if (Array.isArray(content.parts)) {
          content.parts = content.parts.map((part) => {
            if (part.type === "text" && typeof part.text === "string") {
              const res = neutralizePromptInjectionText(part.text);
              if (res.matchedReasons.length > 0) {
                reasons.push(...res.matchedReasons);
                return { ...part, text: res.text };
              }
            }
            return part;
          });
        }

        if (reasons.length > 0) {
          options.onDetection?.({
            reason: reasons.join(","),
            phase: "processInput",
          });
          if (strategy === "block") {
            abort(`PROMPT_INJECTION_BLOCKED:${reasons[0]}`);
          }
        }
      }

      return messageList;
    },

    async processInputStep({
      systemMessages,
      requestContext,
      abort,
    }: ProcessInputStepArgs) {
      const untrusted =
        options.untrustedCheckout === true ||
        requestContext?.get("untrustedCheckout") === true;
      if (!untrusted) {
        return { systemMessages };
      }
      const nextSystem = systemMessages.map((msg) => {
        if (msg.role !== "system" || typeof msg.content !== "string") return msg;
        const res = neutralizePromptInjectionText(msg.content);
        if (res.matchedReasons.length > 0) {
          options.onDetection?.({
            reason: res.matchedReasons.join(","),
            phase: "processInputStep",
          });
          if (strategy === "block") {
            abort(`PROMPT_INJECTION_SYSTEM_BLOCKED:${res.matchedReasons[0]}`);
          }
          return { ...msg, content: res.text };
        }
        return msg;
      });
      return { systemMessages: nextSystem };
    },

    async processToolResult({
      toolName,
      toolCallId,
      args,
      result,
      messages,
      messageList,
      requestContext,
      abort,
    }: ProcessToolResultArgs) {
      const secrets = resolveSecrets(requestContext);
      const neutralized = neutralizePromptInjectionValue(result);
      if (neutralized.matchedReasons.length > 0) {
        options.onDetection?.({
          reason: neutralized.matchedReasons.join(","),
          phase: "processToolResult",
        });
        if (strategy === "block") {
          abort(`PROMPT_INJECTION_TOOL_BLOCKED:${neutralized.matchedReasons[0]}`);
        }
        const safeResult = sanitizeUntrustedToolOutput(
          neutralized.value,
          secrets
        );
        const safeArgs = redactSensitiveValue(args, secrets);
        for (const msg of messages) {
          const parts = msg.content?.parts;
          if (!Array.isArray(parts)) continue;
          for (const part of parts) {
            if (
              part.type === "tool-invocation" &&
              part.toolInvocation?.toolCallId === toolCallId
            ) {
              part.toolInvocation = {
                ...part.toolInvocation,
                args: safeArgs,
              };
            }
          }
        }
        messageList.updateToolInvocation({
          type: "tool-invocation",
          toolInvocation: {
            state: "result",
            toolCallId,
            toolName,
            args: safeArgs,
            result: safeResult,
          },
        });
      }
      return messageList;
    },
  };
}

export function createOptionalLlmPromptInjectionDetector(
  model?: MastraModelConfig
): PromptInjectionDetector | null {
  if (!model) return null;
  return new PromptInjectionDetector({
    model,
    strategy: "rewrite",
    threshold: 0.75,
  });
}

function mapAgencyRoleToSkillRole(role?: AgencyAgentRole): AgentRole | undefined {
  switch (role) {
    case "product_discovery":
      return "discovery";
    case "software_architect":
      return "architect";
    case "ux_designer":
      return "visual";
    case "tech_lead":
      return "builder";
    case "qa_appsec":
      return "security";
    case "orchestrator":
      return "copilot";
    default:
      return undefined;
  }
}

export function createUzinaSkillsCatalogProcessor(params: {
  role?: AgencyAgentRole;
  skillsDir?: string;
  preferredLeadName?: string;
  includeCritique?: boolean;
}) {
  return {
    id: "uzina-skills-catalog",
    name: "Uzina Progressive Skills Catalog",
    async processInputStep({
      systemMessages,
      requestContext,
    }: ProcessInputStepArgs) {
      const controllerMode = requestContext?.get("controllerMode") as
        | string
        | undefined;
      const modeFallbackRole: AgencyAgentRole | undefined =
        controllerMode === "plan"
          ? "software_architect"
          : controllerMode === "build"
            ? "tech_lead"
            : controllerMode === "review"
              ? "qa_appsec"
              : controllerMode === "research"
                ? "product_discovery"
                : undefined;
      const dynamicRole =
        (requestContext?.get("agencyRole") as AgencyAgentRole | undefined) ??
        modeFallbackRole ??
        params.role;
      const skillRole = mapAgencyRoleToSkillRole(dynamicRole);
      const rolesFilter: AgentRole[] | undefined = skillRole
        ? skillRole === "security"
          ? ["security", "verifier"]
          : [skillRole]
        : undefined;

      const preferredLeadFromCtx = requestContext?.get("preferredLeadSkill");
      const preferredLeadName =
        typeof preferredLeadFromCtx === "string" && preferredLeadFromCtx.trim()
          ? preferredLeadFromCtx.trim()
          : params.preferredLeadName;

      const includeCritiqueFromCtx = requestContext?.get("includeCritique");
      const includeCritique =
        typeof includeCritiqueFromCtx === "boolean"
          ? includeCritiqueFromCtx
          : (params.includeCritique ??
            (dynamicRole === "qa_appsec" ||
              dynamicRole === "ux_designer" ||
              requestContext?.get("controllerMode") === "review"));

      const ctx = createUzinaSkillsContext(params.skillsDir, rolesFilter, {
        preferredLeadName,
        includeCritique,
      });
      if (!ctx.catalogMarkdown) {
        return { systemMessages };
      }

      const catalogMessageContent = [
        ctx.catalogMarkdown,
        "Quando uma tarefa corresponder a uma skill acima, chame a tool `load_uzina_skill` com `skillName` (e opcionalmente `resourcePath` para `references/` ou `templates/`) antes de executar.",
      ].join("\n\n");

      const alreadyInjected = systemMessages.some(
        (m) =>
          typeof m.content === "string" &&
          m.content.includes("<available_skills>")
      );
      if (alreadyInjected) {
        return { systemMessages };
      }

      return {
        systemMessages: [
          ...systemMessages,
          { role: "system" as const, content: catalogMessageContent },
        ],
      };
    },
  };
}

export function createUzinaSemanticRecallProcessor(params: {
  db: UzinaDb;
  topK?: number;
}) {
  const topK = Math.max(1, Math.min(10, params.topK ?? 4));
  return {
    id: "uzina-semantic-recall",
    name: "Uzina Multi-Tenant Semantic Recall (QMD)",
    async processInput({
      messages,
      messageList,
      requestContext,
    }: ProcessInputArgs) {
      const actor = requestContext?.get("actor") as
        | { organizationId?: string }
        | undefined;
      const organizationId = actor?.organizationId;
      if (!organizationId) {
        return messageList;
      }

      const projectIdRaw = requestContext?.get("projectId");
      const projectId =
        typeof projectIdRaw === "string" && projectIdRaw.length > 0
          ? projectIdRaw
          : undefined;

      const lastUserMsg = [...messages]
        .reverse()
        .find((m) => m.role === "user");
      if (!lastUserMsg) {
        return messageList;
      }

      let queryText = "";
      if (typeof lastUserMsg.content?.content === "string") {
        queryText = lastUserMsg.content.content;
      } else if (Array.isArray(lastUserMsg.content?.parts)) {
        queryText = lastUserMsg.content.parts
          .map((p) => (p.type === "text" && typeof p.text === "string" ? p.text : ""))
          .join(" ");
      }
      const trimmedQuery = queryText.trim().slice(0, 320);
      if (trimmedQuery.length < 3) {
        return messageList;
      }

      const res = await searchQmdScoped(params.db, {
        organizationId,
        request: {
          query: trimmedQuery,
          projectId,
          limit: topK,
        },
      }).catch(() => null);

      if (!res || res.hits.length === 0) {
        return messageList;
      }

      const rcSecrets = requestContext?.get("knownSecrets");
      const secrets = Array.isArray(rcSecrets)
        ? rcSecrets.filter((s): s is string => typeof s === "string")
        : [];
      const sanitizeMemoryText = (raw: string): string => {
        const redacted = redactSensitiveText(raw, secrets).replace(
          CONTROL_TAG_RE,
          "[control-tag-escaped]"
        );
        return neutralizePromptInjectionText(redacted).text;
      };

      const lines = res.hits.map(
        (h) =>
          `- [${h.scopeType}] ${sanitizeMemoryText(h.headingPath)}: ${sanitizeMemoryText(h.snippet).slice(0, 260)}`
      );
      const recallBlock = `<uzina_semantic_recall>\n${lines.join("\n")}\n</uzina_semantic_recall>`;

      const existingRecall = messageList.getSystemMessages("uzina-semantic-recall");
      if (existingRecall.length === 0) {
        messageList.addSystem(recallBlock, "uzina-semantic-recall");
      }
      return messageList;
    },
  };
}

export function resolveContextTokenLimit(providerType?: string): number {
  if (providerType === "ollama") {
    return 24_000;
  }
  return 96_000;
}

const CORE_PROGRESSIVE_TOOL_PREFIXES = [
  "mastra_workspace_read",
  "mastra_workspace_edit",
  "mastra_workspace_write",
  "mastra_workspace_grep",
  "mastra_workspace_list",
  "mastra_workspace_ast_edit",
  "read_file",
  "edit_file",
  "write_file",
  "grep",
];

export function splitToolsForProgressiveDisclosure(
  toolsCatalog: ToolsInput,
  coreToolNames?: readonly string[]
): { coreTools: ToolsInput; deferredTools: ToolsInput } {
  const coreTools: ToolsInput = {};
  const deferredTools: ToolsInput = {};
  const explicitCore = coreToolNames ? new Set(coreToolNames) : null;

  for (const [name, tool] of Object.entries(toolsCatalog)) {
    const isCore = explicitCore
      ? explicitCore.has(name)
      : CORE_PROGRESSIVE_TOOL_PREFIXES.some((prefix) => name.startsWith(prefix));
    if (isCore) {
      coreTools[name] = tool;
    } else {
      deferredTools[name] = tool;
    }
  }
  return { coreTools, deferredTools };
}

type ToolSearchMap = NonNullable<
  ConstructorParameters<typeof ToolSearchProcessor>[0]["tools"]
>;
type ToolSearchEntry = ToolSearchMap[string];

function isToolSearchEntry(value: unknown): value is ToolSearchEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof (value as { id?: unknown }).id === "string"
  );
}

function toToolSearchMap(tools: ToolsInput): ToolSearchMap {
  const result: ToolSearchMap = {};
  for (const [name, tool] of Object.entries(tools)) {
    if (isToolSearchEntry(tool)) {
      result[name] = tool;
    }
  }
  return result;
}

export interface UzinaPiiDetectorOptions {
  model?: MastraModelConfig;
  strategy?: "block" | "warn" | "filter" | "redact";
  redactionMethod?: "mask" | "placeholder" | "remove";
}

function transformMastraDbMessageText(
  msg: MastraDBMessage,
  transform: (text: string) => string
): MastraDBMessage {
  const content = msg.content;
  if (!content) return msg;

  const nextParts = Array.isArray(content.parts)
    ? content.parts.map((part) => {
        if (part.type === "text" && typeof part.text === "string") {
          return { ...part, text: transform(part.text) };
        }
        return part;
      })
    : content.parts;

  const nextContent =
    typeof content.content === "string"
      ? transform(content.content)
      : content.content;

  return {
    ...msg,
    content: {
      ...content,
      content: nextContent,
      parts: nextParts,
    },
  };
}

export function createUzinaPiiDetectorProcessor(
  options: UzinaPiiDetectorOptions = {}
): InputProcessor & OutputProcessor {
  if (options.model) {
    return new PIIDetector({
      model: options.model,
      strategy: options.strategy ?? "redact",
      redactionMethod: options.redactionMethod ?? "placeholder",
    });
  }

  const scrubText = (text: string): string =>
    text
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[REDACTED_CPF]")
      .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, "[REDACTED_CNPJ]")
      .replace(
        /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
        "[REDACTED_EMAIL]"
      );

  return {
    id: "uzina-pii-detector",
    name: "Uzina Deterministic PII Detector",
    async processInput({ messages, messageList }: ProcessInputArgs) {
      if (messageList) {
        for (const msg of messageList.get.all.db()) {
          Object.assign(msg, transformMastraDbMessageText(msg, scrubText));
        }
        return messageList;
      }
      return messages.map((msg) => transformMastraDbMessageText(msg, scrubText));
    },
    async processOutputResult({
      messages,
      messageList,
    }: ProcessOutputResultArgs) {
      if (messageList) {
        for (const msg of messageList.get.all.db()) {
          Object.assign(msg, transformMastraDbMessageText(msg, scrubText));
        }
        return messageList;
      }
      return messages.map((msg) => transformMastraDbMessageText(msg, scrubText));
    },
  };
}

export function createUzinaSystemPromptScrubberProcessor(options?: {
  model?: MastraModelConfig;
  bufferSize?: number;
}): OutputProcessor {
  if (options?.model) {
    return new SystemPromptScrubber({
      model: options.model,
      strategy: "redact",
      redactionMethod: "placeholder",
    });
  }

  const scrubPromptLeak = (text: string): string =>
    text.replace(
      /(?:<<\s*SYS\s*>>|<\|im_start\|>\s*system|\[SYSTEM_PROMPT_LEAK\])[\s\S]*?(?:<<\s*\/SYS\s*>>|<\|im_end\|>|$)/gi,
      "[REDACTED_SYSTEM_PROMPT]"
    );

  return {
    id: "uzina-system-prompt-scrubber",
    name: "Uzina System Prompt Scrubber",
    async processOutputResult({
      messages,
      messageList,
    }: ProcessOutputResultArgs) {
      if (messageList) {
        for (const msg of messageList.get.all.db()) {
          Object.assign(
            msg,
            transformMastraDbMessageText(msg, scrubPromptLeak)
          );
        }
        return messageList;
      }
      return messages.map((msg) =>
        transformMastraDbMessageText(msg, scrubPromptLeak)
      );
    },
  };
}

export function createUzinaBatchPartsProcessor(options?: {
  batchSize?: number;
  maxWaitTime?: number;
}): OutputProcessor {
  return new BatchPartsProcessor({
    batchSize: options?.batchSize ?? 200,
    maxWaitTime: options?.maxWaitTime,
    emitOnNonText: true,
  });
}

export function createUzinaTokenCostControlProcessor(options: {
  maxCostUsd: number;
  scope?: "run" | "resource" | "thread" | "user" | "organization" | "session";
  window?: "1h" | "6h" | "24h" | "7d" | "30d" | "365d";
  hasObservabilityAggregateStorage: boolean;
}): InputProcessor | null {
  // Gotcha #6: TokenCostControl exige storage de observabilidade com getMetricAggregate
  if (!options.hasObservabilityAggregateStorage) {
    return null;
  }
  return new TokenCostControl({
    maxCost: options.maxCostUsd,
    scope: options.scope ?? "organization",
    window: options.window ?? "24h",
    strategy: "block",
  });
}

export function createUzinaResponseCacheProcessor(options?: {
  cache?: ConstructorParameters<typeof ResponseCache>[0]["cache"];
}): ResponseCache | null {
  if (!options?.cache) {
    return null;
  }
  return new ResponseCache({
    cache: options.cache,
  });
}

export function createUzinaInputProcessors(params: {
  knownSecrets?: readonly string[] | (() => readonly string[]);
  toolsCatalog?: ToolsInput;
  providerType?: string;
  untrustedCheckout?: boolean;
  promptInjectionModel?: MastraModelConfig;
  enableUnicodeNormalizer?: boolean;
  enableTransientToolCallFilter?: boolean;
  preserveRecentToolSteps?: number;
  enablePiiDetector?: boolean;
  piiModel?: MastraModelConfig;
  tokenCostControl?: {
    maxCostUsd: number;
    scope?: "run" | "resource" | "thread" | "user" | "organization" | "session";
    window?: "1h" | "6h" | "24h" | "7d" | "30d" | "365d";
    hasObservabilityAggregateStorage: boolean;
  };
  enableResponseCache?: boolean;
}): InputProcessorOrWorkflow[] {
  // Preservar indices [0] e [1] para compatibilidade com slice26
  const processors: InputProcessorOrWorkflow[] = [
    createUzinaPromptInjectionGuardProcessor({
      untrustedCheckout: params.untrustedCheckout,
      knownSecrets: params.knownSecrets,
    }),
    createSecretRedactionProcessor({ knownSecrets: params.knownSecrets }),
  ];

  if (params.enablePiiDetector) {
    processors.push(
      createUzinaPiiDetectorProcessor({ model: params.piiModel })
    );
  }

  if (params.tokenCostControl) {
    const costProc = createUzinaTokenCostControlProcessor(
      params.tokenCostControl
    );
    if (costProc) {
      processors.push(costProc);
    }
  }

  if (params.enableResponseCache) {
    const cacheProc = createUzinaResponseCacheProcessor();
    if (cacheProc) {
      processors.push(cacheProc);
    }
  }

  if (params.enableUnicodeNormalizer ?? true) {
    processors.push(
      new UnicodeNormalizer({
        stripControlChars: false,
        preserveEmojis: true,
        collapseWhitespace: true,
        trim: true,
      })
    );
  }

  const llmDetector = createOptionalLlmPromptInjectionDetector(
    params.promptInjectionModel
  );
  if (llmDetector) {
    processors.push(llmDetector);
  }

  const toolsCount = params.toolsCatalog
    ? Object.keys(params.toolsCatalog).length
    : 0;
  if (params.toolsCatalog && toolsCount >= TOOL_SEARCH_THRESHOLD) {
    const { deferredTools } = splitToolsForProgressiveDisclosure(
      params.toolsCatalog
    );
    const searchCatalog =
      Object.keys(deferredTools).length > 0 ? deferredTools : params.toolsCatalog;
    processors.push(
      new ToolSearchProcessor({
        tools: toToolSearchMap(searchCatalog),
        includeResolvedTools: true,
        storage: "context",
        search: {
          topK: 5,
          autoLoad: true,
        },
      })
    );
  }

  if (params.enableTransientToolCallFilter) {
    processors.push(
      createUzinaTransientContextFilter({
        filterAfterToolSteps: params.preserveRecentToolSteps ?? 4,
        preserveModelOutput: true,
      })
    );
  }

  processors.push(
    new TokenLimiterProcessor({
      limit: resolveContextTokenLimit(params.providerType),
      trimMode: "best-fit",
    })
  );

  return processors;
}

export function createUzinaOutputProcessors(params: {
  knownSecrets?: readonly string[] | (() => readonly string[]);
  onTailFlushed?: (flushedTail: string) => void;
  enableToolResultOffload?: boolean;
  workspaceRoot?: string;
  toolResultOffloadMaxBytes?: number;
  enablePiiDetector?: boolean;
  enableSystemPromptScrubber?: boolean;
  enableBatchParts?: boolean;
  batchPartsSize?: number;
  scrubberModel?: MastraModelConfig;
}): OutputProcessorOrWorkflow[] {
  return [
    createSecretRedactionProcessor({
      knownSecrets: params.knownSecrets,
      onTailFlushed: params.onTailFlushed,
    }),
    ...(params.enablePiiDetector
      ? [createUzinaPiiDetectorProcessor({ model: params.scrubberModel })]
      : []),
    ...(params.enableSystemPromptScrubber
      ? [createUzinaSystemPromptScrubberProcessor({ model: params.scrubberModel })]
      : []),
    ...(params.enableBatchParts
      ? [createUzinaBatchPartsProcessor({ batchSize: params.batchPartsSize ?? 200 })]
      : []),
    ...(params.enableToolResultOffload
      ? [
          createUzinaToolResultOffloadProcessor({
            workspaceRoot: params.workspaceRoot,
            maxInlineBytes: params.toolResultOffloadMaxBytes,
            knownSecrets: params.knownSecrets,
          }),
        ]
      : []),
  ];
}

export function createUzinaErrorProcessors(): ErrorProcessorOrWorkflow[] {
  return defaultStabilityErrorProcessors();
}

const SENSITIVE_FILE_SEGMENT_RE =
  /(?:^|[\\/])(?:\.env(?:\.[^\\/]*)?|\.master-key|\.git[\\/](?:config|hooks)(?:$|[\\/])|[^\\/]+\.(?:pem|key)$)/i;

export function isSensitiveWorkspaceFile(filePath: string): boolean {
  const normalized = filePath.trim();
  if (!normalized) return true;
  if (SENSITIVE_FILE_SEGMENT_RE.test(normalized)) return true;
  const base = path.basename(normalized).toLowerCase();
  return (
    base === ".env" ||
    base.startsWith(".env.") ||
    base === ".master-key" ||
    base.endsWith(".pem") ||
    base.endsWith(".key")
  );
}

export function createUzinaAgentsMdInjector(options: {
  workspaceRoot?: string | null;
  untrustedCheckout?: boolean;
  maxTokens?: number;
} = {}): AgentsMDInjector {
  const resolveValidRoot = (args?: ProcessInputStepArgs): string | undefined => {
    const candidate =
      (args?.requestContext?.get("workspaceRoot") as string | undefined) ??
      options.workspaceRoot;
    if (typeof candidate !== "string" || candidate.trim().length === 0) {
      return undefined;
    }
    try {
      const resolved = path.resolve(/*turbopackIgnore: true*/ candidate);
      if (!fs.existsSync(/*turbopackIgnore: true*/ resolved)) return undefined;
      return assertPathInsideWorkspace(resolved, resolved, { allowRoot: true });
    } catch {
      return undefined;
    }
  };

  return new AgentsMDInjector({
    maxTokens: options.maxTokens ?? 1500,
    isEnabled: (args) => {
      if (options.untrustedCheckout) return false;
      if (args.requestContext?.get("untrustedCheckout") === true) return false;
      return resolveValidRoot(args) !== undefined;
    },
    getBasePath: (args) => resolveValidRoot(args),
    getReader: (args) => {
      const root = resolveValidRoot(args);
      if (!root) {
        return {
          pathExists: () => false,
          isDirectory: () => false,
          readFile: () => {
            throw new Error("AGENTS_READER_DISABLED: workspaceRoot ausente.");
          },
        };
      }
      return {
        pathExists: (targetPath: string) => {
          try {
            if (isSensitiveWorkspaceFile(targetPath)) return false;
            const resolved = assertPathInsideWorkspace(root, targetPath, {
              allowRoot: true,
            });
            const stat = fs.lstatSync(/*turbopackIgnore: true*/ resolved);
            if (stat.isSymbolicLink()) return false;
            return true;
          } catch {
            return false;
          }
        },
        isDirectory: (targetPath: string) => {
          try {
            const resolved = assertPathInsideWorkspace(root, targetPath, {
              allowRoot: true,
            });
            const stat = fs.lstatSync(/*turbopackIgnore: true*/ resolved);
            return !stat.isSymbolicLink() && stat.isDirectory();
          } catch {
            return false;
          }
        },
        readFile: (targetPath: string) => {
          if (isSensitiveWorkspaceFile(targetPath)) {
            throw new Error("Acesso negado a arquivo sensível.");
          }
          const resolved = assertPathInsideWorkspace(root, targetPath);
          const stat = fs.lstatSync(/*turbopackIgnore: true*/ resolved);
          if (stat.isSymbolicLink()) {
            throw new Error("Symlinks não são permitidos em AgentsMDInjector.");
          }
          const raw = fs.readFileSync(/*turbopackIgnore: true*/ resolved, "utf8");
          const sanitized = redactSensitiveText(raw).replace(
            CONTROL_TAG_RE,
            "[control-tag-escaped]"
          );
          return sanitized.slice(0, 6000);
        },
      };
    },
  });
}

export function createUzinaSkillsContext(
  skillsDir?: string,
  roles?: AgentRole[],
  stageSelection?: {
    preferredLeadName?: string;
    includeCritique?: boolean;
  }
): {
  entries: SkillCatalogEntry[];
  catalogMarkdown: string;
} {
  try {
    const rawDefinitions = loadNativeSkills({ skillsDir, roles });
    const definitions = stageSelection
      ? selectNonConflictingSkillsForStage(rawDefinitions, stageSelection)
      : rawDefinitions;
    const entries: SkillCatalogEntry[] = definitions
      .map((skill) => ({
        name: skill.name,
        description: skill.description,
        location: `packages/skills/${skill.name}/SKILL.md`,
        source: "uzina-native",
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      entries,
      catalogMarkdown: formatSkillsCatalog(entries),
    };
  } catch {
    return {
      entries: [],
      catalogMarkdown: "",
    };
  }
}

export function createBudgetGuardProcessor(params: {
  db: UzinaDb;
  projectId: string;
  budgetCapUsd: number | null | undefined;
  modelId?: string;
  onBudgetExceeded?: (info: {
    accumulatedUsd: number;
    budgetCapUsd: number;
  }) => void;
}) {
  return {
    id: "uzina-budget-guard",
    name: "Uzina Project Budget Guard",
    async processOutputStep({
      usage,
      messageList,
      abort,
    }: ProcessOutputStepArgs) {
      const cap = params.budgetCapUsd;
      if (typeof cap !== "number" || !Number.isFinite(cap) || cap <= 0) {
        return messageList;
      }
      const usageRec = usage as {
        inputTokens?: number;
        outputTokens?: number;
      };
      const stepCost = estimateTokenCostUsd(params.modelId ?? "gpt-4o-mini", {
        inputTokens: usageRec.inputTokens ?? 0,
        outputTokens: usageRec.outputTokens ?? 0,
      });
      const accumulated = await getProjectAccumulatedCostUsd(
        params.db,
        params.projectId,
        stepCost
      );
      if (accumulated >= cap) {
        params.onBudgetExceeded?.({
          accumulatedUsd: accumulated,
          budgetCapUsd: cap,
        });
        abort("BUDGET_CAP_EXCEEDED");
      }
      return messageList;
    },
  };
}

function extractToolErrorText(result: unknown): string | undefined {
  if (!result || typeof result !== "object") {
    return undefined;
  }
  const rec = result as Record<string, unknown>;
  if (rec.isError === true || rec.ok === false || typeof rec.error === "string") {
    const msg =
      typeof rec.error === "string"
        ? rec.error
        : typeof rec.message === "string"
          ? rec.message
          : JSON.stringify(rec);
    return msg.slice(0, 500);
  }
  return undefined;
}

/**
 * Conecta o `StuckDetector` aos hooks nativos do Mastra (`processToolResult` e `processOutputStep`)
 * usando `TripWire` (`abort(reason, { retry: true })` na 2ª falha para exigir hipótese de causa-raiz
 * e `abort(..., { retry: false })` quando um `StuckAlert` fatal é disparado).
 * Requer `maxProcessorRetries >= 2` no `Agent` para que o retry do TripWire funcione.
 */
export function createUzinaStuckDetectorProcessor(params: {
  detector?: StuckDetector;
  onAlert?: (alert: StuckAlertV2Extension) => void;
} = {}) {
  const detector = params.detector ?? new StuckDetector();
  let turnIndex = 0;

  return {
    id: "uzina-stuck-detector",
    name: "Uzina Stuck Detector (TripWire)",
    processToolResult({ result, toolName, args, abort }: ProcessToolResultArgs): void {
      const errorMessage = extractToolErrorText(result);
      const alert = detector.recordTurn({
        turnIndex: turnIndex++,
        actionType: "tool_call",
        toolName,
        actionSignature:
          args !== undefined ? JSON.stringify(args).slice(0, 200) : undefined,
        observationSignature:
          typeof result === "string"
            ? result.slice(0, 200)
            : JSON.stringify(result)?.slice(0, 200),
        errorMessage,
      });

      if (alert) {
        params.onAlert?.(alert);
        abort(`STUCK_DETECTED:${alert.pattern}: ${alert.reason}`, {
          retry: false,
        });
      }

      if (errorMessage) {
        const strike = detector.getStrikeStatus();
        if (
          strike.requiresRootCauseHypothesis &&
          !strike.escalateToArchitect &&
          strike.directiveMessage
        ) {
          abort(strike.directiveMessage, { retry: true });
        }
      }
    },
    processOutputStep({
      messageList,
      toolCalls,
      text,
      abort,
    }: ProcessOutputStepArgs) {
      if (!toolCalls || toolCalls.length === 0) {
        const alert = detector.recordTurn({
          turnIndex: turnIndex++,
          actionType: "assistant_text",
          observationSignature: (text ?? "").slice(0, 200),
        });
        if (alert) {
          params.onAlert?.(alert);
          abort(`STUCK_DETECTED:${alert.pattern}: ${alert.reason}`, {
            retry: false,
          });
        }
      }
      return messageList;
    },
  };
}
