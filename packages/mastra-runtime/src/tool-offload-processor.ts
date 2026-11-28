import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { ProcessToolResultArgs } from "@mastra/core/processors";
import { ToolCallFilter } from "@mastra/core/processors";
import { assertPathInsideWorkspace, redactSensitiveText } from "@uzina/core";

export const DEFAULT_TOOL_OFFLOAD_MAX_BYTES = 16_384;
export const DEFAULT_TOOL_OFFLOAD_PREVIEW_CHARS = 600;

export interface UzinaToolResultOffloadOptions {
  workspaceRoot?: string;
  maxInlineBytes?: number;
  previewChars?: number;
  knownSecrets?: readonly string[] | (() => readonly string[]);
}

export interface OffloadedToolResultPayload {
  offloaded: true;
  toolName: string;
  path: string;
  totalBytes: number;
  head: string;
  tail: string;
  hint: string;
}

function resolveKnownSecrets(
  source?: readonly string[] | (() => readonly string[])
): readonly string[] {
  if (!source) return [];
  return typeof source === "function" ? source() : source;
}

/**
 * Garante que `.uzina/scratch/` esteja listado em `.git/info/exclude`
 * para que artefatos temporários de offload nunca poluam `git status` ou diffs.
 */
export function ensureScratchExcludedFromGit(workspaceRoot: string): void {
  const gitDir = path.join(workspaceRoot, ".git");
  if (!fs.existsSync(gitDir)) {
    return;
  }
  const infoDir = path.join(gitDir, "info");
  const excludeFile = path.join(infoDir, "exclude");
  try {
    fs.mkdirSync(infoDir, { recursive: true });
    const existing = fs.existsSync(excludeFile)
      ? fs.readFileSync(excludeFile, "utf8")
      : "";
    const entry = ".uzina/scratch/";
    if (!existing.split(/\r?\n/).some((line) => line.trim() === entry)) {
      const prefix = existing.length > 0 && !existing.endsWith("\n") ? "\n" : "";
      fs.writeFileSync(excludeFile, `${existing}${prefix}${entry}\n`, "utf8");
    }
  } catch {
    // Best-effort: repositórios read-only ou sem .git/info gravável não devem abortar o agente.
  }
}

function serializeToolResult(result: unknown): string {
  if (typeof result === "string") {
    return result;
  }
  try {
    return JSON.stringify(result, null, 2) ?? String(result);
  } catch {
    return String(result);
  }
}

function resolveWorkspaceRootFromArgs(
  args: ProcessToolResultArgs,
  fallbackRoot?: string
): string | null {
  const fromContext = args.requestContext?.get("workspaceRoot");
  if (typeof fromContext === "string" && fromContext.trim().length > 0) {
    return fromContext.trim();
  }
  if (typeof fallbackRoot === "string" && fallbackRoot.trim().length > 0) {
    return fallbackRoot.trim();
  }
  return null;
}

/**
 * Redige segredos no payload da tool e, quando ultrapassa `maxInlineBytes`, grava o conteúdo
 * completo em `.uzina/scratch/<tool>-<hash>.txt` (contido via `assertPathInsideWorkspace`)
 * devolvendo um ponteiro compacto com `head` e `tail`.
 */
export function offloadToolResultPayload(params: {
  toolName: string;
  result: unknown;
  workspaceRoot?: string | null;
  maxInlineBytes?: number;
  previewChars?: number;
  knownSecrets?: readonly string[];
}): unknown {
  const maxInlineBytes =
    params.maxInlineBytes ?? DEFAULT_TOOL_OFFLOAD_MAX_BYTES;
  const previewChars = params.previewChars ?? DEFAULT_TOOL_OFFLOAD_PREVIEW_CHARS;
  const secrets = params.knownSecrets ?? [];
  const rawText = serializeToolResult(params.result);
  const redactedText = redactSensitiveText(rawText, secrets);
  const totalBytes = Buffer.byteLength(redactedText, "utf8");

  if (totalBytes <= maxInlineBytes) {
    if (typeof params.result === "string" && redactedText !== params.result) {
      return redactedText;
    }
    return params.result;
  }

  const safeToolName = params.toolName
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .slice(0, 48);
  const digest = crypto
    .createHash("sha256")
    .update(redactedText)
    .digest("hex")
    .slice(0, 12);
  const relativeScratchPath = `.uzina/scratch/${safeToolName}-${digest}.txt`;

  if (params.workspaceRoot) {
    try {
      const canonicalRoot = assertPathInsideWorkspace(
        params.workspaceRoot,
        params.workspaceRoot,
        { allowRoot: true }
      );
      ensureScratchExcludedFromGit(canonicalRoot);
      const scratchDir = assertPathInsideWorkspace(
        canonicalRoot,
        path.join(canonicalRoot, ".uzina", "scratch")
      );
      fs.mkdirSync(scratchDir, { recursive: true });
      const targetFile = assertPathInsideWorkspace(
        canonicalRoot,
        path.join(canonicalRoot, relativeScratchPath)
      );
      fs.writeFileSync(targetFile, redactedText, "utf8");
    } catch {
      // Se falhar ao gravar em disco, ainda retornamos o resumo truncado para proteger o contexto.
    }
  }

  const head = redactedText.slice(0, previewChars);
  const tail =
    redactedText.length > previewChars * 2
      ? redactedText.slice(-previewChars)
      : "";

  const payload: OffloadedToolResultPayload = {
    offloaded: true,
    toolName: params.toolName,
    path: relativeScratchPath,
    totalBytes,
    head,
    tail,
    hint: `Resultado completo (${totalBytes} bytes) salvo em '${relativeScratchPath}'. Use read_file/grep com offset/limit se precisar inspecionar trechos específicos.`,
  };
  return payload;
}

/**
 * Output processor compatível com `@mastra/core/processors` que executa o offload de
 * resultados volumosos de tools para `.uzina/scratch/` sem alterar o histórico persistido.
 */
export function createUzinaToolResultOffloadProcessor(
  options: UzinaToolResultOffloadOptions = {}
) {
  return {
    id: "uzina-tool-result-offload",
    name: "Uzina Tool Result Offload",
    processToolResult(args: ProcessToolResultArgs): void {
      const secrets = resolveKnownSecrets(options.knownSecrets);
      const root = resolveWorkspaceRootFromArgs(args, options.workspaceRoot);
      offloadToolResultPayload({
        toolName: args.toolName,
        result: args.result,
        workspaceRoot: root,
        maxInlineBytes: options.maxInlineBytes,
        previewChars: options.previewChars,
        knownSecrets: secrets,
      });
    },
  };
}

/**
 * Filtro transiente de chamadas de ferramentas antigas usando `ToolCallFilter` nativo
 * do `@mastra/core/processors`, preservando apenas os últimos N passos com tools
 * no prompt enviado ao LLM sem alterar o histórico persistido em memória.
 */
export function createUzinaTransientContextFilter(options?: {
  exclude?: string[];
  filterAfterToolSteps?: number;
  preserveModelOutput?: boolean;
}): ToolCallFilter {
  return new ToolCallFilter({
    exclude: options?.exclude,
    filterAfterToolSteps: options?.filterAfterToolSteps ?? 4,
    preserveModelOutput: options?.preserveModelOutput ?? true,
  });
}
