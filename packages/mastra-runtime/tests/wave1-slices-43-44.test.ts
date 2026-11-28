import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RequestContext } from "@mastra/core/request-context";
import {
  DEFAULT_HARNESS_RUNTIME_OPTIONS,
  HarnessRuntimeOptionsSchema,
} from "@uzina/contracts";
import { StuckDetector, encryptSecret, parseMasterKeyBuffer } from "@uzina/core";
import {
  closeDb,
  ensureDefaultOrgAndInternalClient,
  getDb,
  projects,
  providerProfiles,
  type UzinaDb,
} from "@uzina/db";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import {
  UzinaVaultModelGateway,
  WorkflowRuntimeError,
  buildCacheableSystemInstructions,
  copyThreadForForkedSubagent,
  createMemoryScoped,
  createReadOnlyAuditorMemory,
  createUzinaInputProcessors,
  createUzinaMemory,
  createUzinaOutputProcessors,
  createUzinaSkillsCatalogProcessor,
  createUzinaStuckDetectorProcessor,
  createUzinaThreadLock,
  createUzinaToolResultOffloadProcessor,
  createUzinaTransientContextFilter,
  getOrCreateUzinaAgentController,
  mergeUzinaWorkingMemoryScoped,
  offloadToolResultPayload,
  resetAgentControllerForTests,
  resetMastraStorageForTests,
  resolveFallbackChainForRole,
  searchQmdScoped,
  splitToolsForProgressiveDisclosure,
  type EmbeddingProvider,
} from "../src/index.js";

function createDeterministicEmbeddingProvider(): EmbeddingProvider {
  return {
    id: "test-deterministic-embedder",
    degraded: false,
    embedQuery: async (text: string) => {
      const lower = text.toLowerCase();
      return [
        lower.includes("auth") ? 1 : 0.1,
        lower.includes("rerank") ? 1 : 0.1,
        lower.includes("vault") ? 1 : 0.1,
        0.5,
      ];
    },
    embedTexts: async (texts: string[]) =>
      texts.map((t) => {
        const lower = t.toLowerCase();
        return [
          lower.includes("auth") ? 1 : 0.1,
          lower.includes("rerank") ? 1 : 0.1,
          lower.includes("vault") ? 1 : 0.1,
          0.5,
        ];
      }),
  };
}

describe("Wave 1 (Slices 43 + 44) — Builder Parity, Context & Memory", () => {
  let db: UzinaDb;
  let orgId: string;
  let projectId: string;
  let tempRoot: string;
  const masterKeyHex = crypto.randomBytes(32).toString("hex");

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "uzina-wave1-"));
    fs.mkdirSync(path.join(tempRoot, ".git", "info"), { recursive: true });
    fs.writeFileSync(path.join(tempRoot, ".git", "HEAD"), "ref: refs/heads/main\n");

    const ctx = await getDb({ dataDir: ":memory:" });
    db = ctx.db;
    const seeded = await ensureDefaultOrgAndInternalClient(db);
    orgId = seeded.organizationId;
    const [proj] = await db
      .insert(projects)
      .values({
        clientId: seeded.internalClientId,
        name: "Wave 1 Test Project",
        slug: `wave1-proj-${Date.now()}`,
        status: "active",
      })
      .returning({ id: projects.id });
    projectId = proj!.id;

    const keyBuf = parseMasterKeyBuffer(masterKeyHex);
    await db.insert(providerProfiles).values([
      {
        organizationId: orgId,
        name: "Anthropic Primary",
        providerType: "anthropic",
        encryptedApiKey: encryptSecret({
          plaintext: "sk-ant-secret-wave1-123456",
          masterKey: keyBuf,
          organizationId: orgId,
          providerType: "anthropic",
        }),
        isDefault: true,
      },
      {
        organizationId: orgId,
        name: "OpenAI Compatible Fallback",
        providerType: "openai_compatible",
        encryptedApiKey: encryptSecret({
          plaintext: "sk-openai-secret-wave1-654321",
          masterKey: keyBuf,
          organizationId: orgId,
          providerType: "openai_compatible",
        }),
        isDefault: false,
      },
    ]);
  });

  afterAll(async () => {
    vi.useRealTimers();
    await resetAgentControllerForTests().catch(() => undefined);
    await resetMastraStorageForTests().catch(() => undefined);
    await closeDb().catch(() => undefined);
    try {
      fs.rmSync(tempRoot, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 50,
      });
    } catch {
      // No Windows, LibSQL pode manter o handle de arquivo por alguns ms no temp dir.
    }
  });

  test("HarnessRuntimeOptionsSchema aplica defaults esperados", () => {
    expect(DEFAULT_HARNESS_RUNTIME_OPTIONS).toMatchObject({
      enableUnicodeNormalizer: true,
      maxProcessorRetries: 3,
      toolResultOffloadMaxBytes: 16_384,
      omActivateAfterIdleSeconds: 900,
    });
    const parsed = HarnessRuntimeOptionsSchema.parse({
      enableQmdRerank: true,
      maxProcessorRetries: 2,
    });
    expect(parsed.enableQmdRerank).toBe(true);
    expect(parsed.maxProcessorRetries).toBe(2);
  });

  test.each([
    { field: "toolResultOffloadMaxBytes", value: 100 },
    { field: "maxProcessorRetries", value: 99 },
    { field: "omActivateAfterIdleSeconds", value: 10 },
  ])("HarnessRuntimeOptionsSchema rejeita limite inválido em $field=$value", ({ field, value }) => {
    expect(() =>
      HarnessRuntimeOptionsSchema.parse({ [field]: value })
    ).toThrow();
  });

  test("ToolResultOffload grava payloads grandes em .uzina/scratch/ com redação, sanitiza traversal e exclui do git", () => {
    const small = offloadToolResultPayload({
      toolName: "read_file",
      result: "ok SUPER_SECRET_TOKEN_XYZ",
      workspaceRoot: tempRoot,
      maxInlineBytes: 1200,
      previewChars: 80,
      knownSecrets: ["SUPER_SECRET_TOKEN_XYZ"],
    });
    expect(typeof small).toBe("string");
    expect(String(small)).not.toContain("SUPER_SECRET_TOKEN_XYZ");

    const huge = `HEADER_START\n${"x".repeat(2500)}\nSUPER_SECRET_TOKEN_XYZ\nTAIL_END`;
    const offloaded = offloadToolResultPayload({
      toolName: "../../evil/grep",
      result: { items: huge },
      workspaceRoot: tempRoot,
      maxInlineBytes: 1200,
      previewChars: 80,
      knownSecrets: ["SUPER_SECRET_TOKEN_XYZ"],
    }) as {
      offloaded: boolean;
      path: string;
      totalBytes: number;
      head: string;
      tail: string;
    };

    expect(offloaded.offloaded).toBe(true);
    expect(offloaded.path).toMatch(/^\.uzina\/scratch\/[-a-z0-9_]+\.txt$/);
    expect(offloaded.path).not.toContain("..");
    expect(offloaded.totalBytes).toBeGreaterThan(2000);
    expect(offloaded.head).toContain("HEADER_START");
    expect(offloaded.tail).toContain("TAIL_END");

    const written = fs.readFileSync(path.join(tempRoot, offloaded.path), "utf8");
    expect(written).not.toContain("SUPER_SECRET_TOKEN_XYZ");
    const exclude = fs.readFileSync(
      path.join(tempRoot, ".git", "info", "exclude"),
      "utf8"
    );
    expect(exclude).toContain(".uzina/scratch/");

    // Workspace sem .git não deve lançar erro ao fazer offload
    const noGitRoot = fs.mkdtempSync(path.join(os.tmpdir(), "uzina-nogit-"));
    try {
      const noGitRes = offloadToolResultPayload({
        toolName: "grep",
        result: "y".repeat(2000),
        workspaceRoot: noGitRoot,
        maxInlineBytes: 500,
      }) as { offloaded: boolean; path: string };
      expect(noGitRes.offloaded).toBe(true);
      expect(fs.existsSync(path.join(noGitRoot, noGitRes.path))).toBe(true);
    } finally {
      fs.rmSync(noGitRoot, { recursive: true, force: true });
    }

    const offloadProcessor = createUzinaToolResultOffloadProcessor({
      workspaceRoot: tempRoot,
    });
    expect(offloadProcessor.id).toBe("uzina-tool-result-offload");

    const filter = createUzinaTransientContextFilter({ filterAfterToolSteps: 4 });
    expect(filter.id).toBe("tool-call-filter");
  });

  test("StuckDetectorProcessor dispara TripWire retry:true na 2ª falha e retry:false na 3ª falha", () => {
    const alerts: string[] = [];
    const abortCalls: Array<{ reason?: string; retry?: boolean }> = [];
    const detector = new StuckDetector({ actionErrorThreshold: 3 });
    const processor = createUzinaStuckDetectorProcessor({
      detector,
      onAlert: (a) => alerts.push(a.pattern),
    });

    const invokeFail = () => {
      const abortFn: Parameters<typeof processor.processToolResult>[0]["abort"] = (
        reason,
        opts
      ) => {
        abortCalls.push({ reason, retry: opts?.retry });
        throw new Error(`TRIPWIRE:${reason ?? ""}`);
      };
      processor.processToolResult({
        stepNumber: 0,
        toolName: "edit_file",
        toolCallId: "tc-err",
        args: { path: "a.ts" },
        result: { isError: true, error: "ENOENT" },
        systemMessages: [],
        steps: [],
        state: {},
        messageList: {} as Parameters<typeof processor.processToolResult>[0]["messageList"],
        messages: [],
        abort: abortFn,
      });
    };

    expect(() => invokeFail()).not.toThrow();
    expect(abortCalls).toHaveLength(0);

    expect(() => invokeFail()).toThrow(/TRIPWIRE:2ª falha consecutiva/);
    expect(abortCalls[0]?.retry).toBe(true);

    expect(() => invokeFail()).toThrow(/TRIPWIRE:STUCK_DETECTED:repeated_action_error/);
    expect(abortCalls[1]?.retry).toBe(false);
    expect(alerts).toEqual(["repeated_action_error"]);
  });

  test("InputProcessors e OutputProcessors compõem UnicodeNormalizer, splitToolsForProgressiveDisclosure e Offload", () => {
    const makeTool = (id: string) => ({ id, description: `tool ${id}` });
    const toolsCatalog = {
      read_file: makeTool("read_file"),
      edit_file: makeTool("edit_file"),
      write_file: makeTool("write_file"),
      grep: makeTool("grep"),
      ast_edit: makeTool("ast_edit"),
      tool_a: makeTool("tool_a"),
      tool_b: makeTool("tool_b"),
      tool_c: makeTool("tool_c"),
      tool_d: makeTool("tool_d"),
    };

    const { coreTools, deferredTools } = splitToolsForProgressiveDisclosure(toolsCatalog);
    expect(Object.keys(coreTools)).toEqual([
      "read_file",
      "edit_file",
      "write_file",
      "grep",
    ]);
    expect(Object.keys(deferredTools)).toHaveLength(5);

    const inputProcessors = createUzinaInputProcessors({
      toolsCatalog,
      enableTransientToolCallFilter: true,
    });
    const inputIds = inputProcessors.map((p) => (p as { id?: string }).id);
    expect(inputIds).toContain("unicode-normalizer");
    expect(inputIds).toContain("tool-search");
    expect(inputIds).toContain("tool-call-filter");

    const outputProcessors = createUzinaOutputProcessors({
      workspaceRoot: tempRoot,
      enableToolResultOffload: true,
      toolResultOffloadMaxBytes: 100,
    });
    const outputIds = outputProcessors.map((p) => (p as { id?: string }).id);
    expect(outputIds).toContain("uzina-tool-result-offload");

    const offloadProc = outputProcessors.find(
      (p) => (p as { id?: string }).id === "uzina-tool-result-offload"
    ) as ReturnType<typeof createUzinaToolResultOffloadProcessor>;
    offloadProc.processToolResult({
      stepNumber: 0,
      toolName: "proc_chain",
      toolCallId: "tc-chain",
      args: {},
      result: "z".repeat(400),
      systemMessages: [],
      steps: [],
      state: {},
      messageList: {} as Parameters<typeof offloadProc.processToolResult>[0]["messageList"],
      messages: [],
      abort: (() => {
        throw new Error("unexpected abort");
      }) as Parameters<typeof offloadProc.processToolResult>[0]["abort"],
    });
    const scratchFiles = fs.readdirSync(path.join(tempRoot, ".uzina", "scratch"));
    expect(scratchFiles.some((f) => f.startsWith("proc_chain-"))).toBe(true);
  });

  test.each([
    { mode: "plan", expectedHint: "architecture", excludedHint: "domain-event-storming-bdd" },
    { mode: "build", expectedHint: "tdd", excludedHint: "domain-event-storming-bdd" },
    { mode: "review", expectedHint: "secure-code-audit", excludedHint: "domain-event-storming-bdd" },
    { mode: "research", expectedHint: "domain-event-storming-bdd", excludedHint: "secure-code-audit" },
    { mode: "unknown_mode", expectedHint: "available_skills", excludedHint: "nonexistent-skill" },
  ])("SkillsCatalogProcessor injeta catálogo compatível para controllerMode=$mode", async ({ mode, expectedHint, excludedHint }) => {
    const skillsDir = path.resolve(process.cwd(), "..", "skills");
    const processor = createUzinaSkillsCatalogProcessor({ skillsDir });
    const rc = new RequestContext();
    if (mode !== "unknown_mode") {
      rc.set("controllerMode", mode);
    }
    const res = await processor.processInputStep({
      systemMessages: [],
      requestContext: rc,
    } as Parameters<typeof processor.processInputStep>[0]);
    expect(Array.isArray(res.systemMessages)).toBe(true);
    const joined = res.systemMessages
      .map((m) => (typeof m.content === "string" ? m.content : ""))
      .join("\n")
      .toLowerCase();
    expect(joined).toContain(expectedHint);
    expect(joined).not.toContain(excludedHint);
  });

  test("ModelResolver: prompt caching Anthropic vs OpenAI, fallback chain e UzinaVaultModelGateway", async () => {
    const anthropicInstr = buildCacheableSystemInstructions({
      staticPrefix: "REGRAS ESTÁTICAS",
      dynamicSuffix: "TAREFA ATUAL",
      providerType: "anthropic",
    });
    expect(Array.isArray(anthropicInstr)).toBe(true);
    const firstBlock = Array.isArray(anthropicInstr) ? anthropicInstr[0] : undefined;
    expect(firstBlock?.providerOptions?.anthropic).toEqual({
      cacheControl: { type: "ephemeral" },
    });

    const openaiInstr = buildCacheableSystemInstructions({
      staticPrefix: "REGRAS",
      dynamicSuffix: "TAREFA",
      providerType: "openai_compatible",
    });
    expect(openaiInstr).toBe("REGRAS\n\nTAREFA");

    const chain = await resolveFallbackChainForRole(db, {
      organizationId: orgId,
      agentRole: "tech_lead",
      masterKey: masterKeyHex,
    });
    expect(chain.length).toBeGreaterThanOrEqual(2);
    expect(chain[0]?.id).toContain("anthropic/");
    expect(chain[1]?.id).toContain("openai/");

    const gateway = new UzinaVaultModelGateway({
      db,
      organizationId: orgId,
      masterKey: masterKeyHex,
    });
    const providers = await gateway.fetchProviders();
    expect(Object.keys(providers)).toEqual(
      expect.arrayContaining(["anthropic", "openai_compatible"])
    );
    const decryptedKey = await gateway.getApiKey("anthropic/claude-sonnet-4-20250514");
    expect(decryptedKey).toBe("sk-ant-secret-wave1-123456");

    // Edge cases negativos: org sem provedores e gateway sem masterKey
    const emptyOrgChain = await resolveFallbackChainForRole(db, {
      organizationId: "00000000-0000-0000-0000-000000000000",
      agentRole: "tech_lead",
      masterKey: masterKeyHex,
    });
    expect(emptyOrgChain).toEqual([]);

    const noKeyGateway = new UzinaVaultModelGateway({
      db,
      organizationId: orgId,
    });
    await expect(
      noKeyGateway.getApiKey("anthropic/claude-sonnet-4-20250514")
    ).rejects.toThrow(/UZINA_VAULT_GATEWAY_NO_MASTER_KEY/);

    const missingOrgGateway = new UzinaVaultModelGateway({
      db,
      organizationId: "00000000-0000-0000-0000-000000000000",
      masterKey: masterKeyHex,
    });
    await expect(
      missingOrgGateway.getApiKey("anthropic/claude-sonnet-4-20250514")
    ).rejects.toThrow(/UZINA_VAULT_GATEWAY_NO_PROVIDER/);
  });

  test("Memory: readOnly auditor, mergeUzinaWorkingMemoryScoped (persistência) e copyThreadForForkedSubagent", async () => {
    const { memory, storage } = await createUzinaMemory({
      db,
      dataDir: tempRoot,
      masterKey: masterKeyHex,
      observationalMemoryEnabled: false,
      activateAfterIdleSeconds: 600,
    });

    const threadId = `thr-wave1-${Date.now()}`;
    const resourceId = `uzina:agency:org:${orgId}:project:${projectId}`;
    await memory.saveThread({
      thread: {
        id: threadId,
        resourceId,
        title: "Thread Principal",
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {},
      },
    });

    const mergeRes = await mergeUzinaWorkingMemoryScoped(memory, {
      threadId,
      resourceId,
      workingMemory: {
        currentPhase: "builder",
        activeSlice: "wave-1",
      },
    });
    expect(mergeRes.atomic).toBe(false);
    const savedWorkingMemory = await memory.getWorkingMemory({
      threadId,
      resourceId,
    });
    expect(savedWorkingMemory).not.toBeNull();
    expect(JSON.parse(savedWorkingMemory!)).toMatchObject({
      currentPhase: "builder",
      activeSlice: "wave-1",
    });

    const copied = await copyThreadForForkedSubagent(memory, {
      sourceThreadId: threadId,
      resourceId,
      title: "Forked Scout",
    });
    expect(copied.threadId).not.toBe(threadId);
    const copiedThread = await memory.getThreadById({ threadId: copied.threadId });
    const sourceThread = await memory.getThreadById({ threadId });
    expect(copiedThread?.title).toBe("Forked Scout");
    expect(copiedThread?.resourceId).toBe(resourceId);
    expect(sourceThread?.title).toBe("Thread Principal");

    const auditor = await createReadOnlyAuditorMemory({
      db,
      dataDir: tempRoot,
      masterKey: masterKeyHex,
    });
    expect(auditor.memory.getMergedThreadConfig().readOnly).toBe(true);
    expect(typeof storage.id).toBe("string");
    expect(storage.id.length).toBeGreaterThan(0);
  });

  test("QMD searchQmdScoped aplica reranker sobre top-20 e faz fallback para ranking RRF em erro", async () => {
    await createMemoryScoped(db, {
      organizationId: orgId,
      input: {
        scopeType: "project",
        scopeId: projectId,
        category: "architecture",
        title: "Auth Architecture",
        content: "Autenticação multi-tenant usa Better Auth com sessões seguras.",
      },
    });
    await createMemoryScoped(db, {
      organizationId: orgId,
      input: {
        scopeType: "project",
        scopeId: projectId,
        category: "architecture",
        title: "Reranker Pipeline",
        content: "O pipeline QMD aplica RRF e reranking cross-encoder opcional.",
      },
    });

    const provider = createDeterministicEmbeddingProvider();
    const baselineRes = await searchQmdScoped(db, {
      organizationId: orgId,
      provider,
      enableRerank: false,
      request: {
        query: "auth reranker",
        projectId,
        limit: 5,
        mode: "hybrid",
      },
    });

    const rerankedRes = await searchQmdScoped(db, {
      organizationId: orgId,
      provider,
      enableRerank: true,
      reranker: async (_query, cands) =>
        cands.map((c) => ({
          id: c.id,
          score: c.text.includes("Reranker Pipeline") ? 0.99 : 0.01,
        })),
      request: {
        query: "auth reranker",
        projectId,
        limit: 5,
        mode: "hybrid",
      },
    });
    expect(rerankedRes.hits.length).toBe(2);
    expect(rerankedRes.hits[0]?.headingPath).toContain("Reranker Pipeline");

    const fallbackRes = await searchQmdScoped(db, {
      organizationId: orgId,
      provider,
      enableRerank: true,
      reranker: async () => {
        throw new Error("RERANKER_OFFLINE");
      },
      request: {
        query: "auth reranker",
        projectId,
        limit: 5,
        mode: "hybrid",
      },
    });
    expect(fallbackRes.hits.map((h) => h.id)).toEqual(
      baselineRes.hits.map((h) => h.id)
    );
  });

  test("AgentController configura id esperado e threadLock isola threads, rejeita 409 e expira TTL", async () => {
    const controller = await getOrCreateUzinaAgentController({
      db,
      dataDir: tempRoot,
      masterKey: masterKeyHex,
    });
    expect(controller.id).toBe("uzina-agent-controller");

    vi.useFakeTimers();
    const lock = createUzinaThreadLock();
    lock.acquire("lock-thread-a");
    expect(() => lock.acquire("lock-thread-b")).not.toThrow();

    expect(() => lock.acquire("lock-thread-a")).toThrowError(WorkflowRuntimeError);
    expect(() => lock.acquire("lock-thread-a")).toThrowError(
      expect.objectContaining({ statusCode: 409, code: "THREAD_LOCKED" })
    );

    // Expiração do TTL (5 min) libera o lock automaticamente
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    expect(() => lock.acquire("lock-thread-a")).not.toThrow();

    lock.release("lock-thread-a");
    lock.release("lock-thread-b");
    vi.useRealTimers();
  });
});
