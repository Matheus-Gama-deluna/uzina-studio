import crypto from "node:crypto";
import { Agent } from "@mastra/core/agent";
import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { describe, expect, test } from "vitest";
import {
  AntiSelfApprovalError,
  FactoryWebhookReplayGuard,
  UzinaDockerSandbox,
  UzinaPromptBlocksManager,
  assertNotSelfApproval,
  captureFailureTraceToDatasetScoped,
  clearUzinaSandboxCache,
  compareUzinaExperiments,
  createMastraStorage,
  createSafeStopWhen,
  createUzinaAgencySupervisor,
  createUzinaDockerRepoTemplate,
  createUzinaInputProcessors,
  createUzinaObservabilityConfig,
  createUzinaOutputProcessors,
  createUzinaTokenCostControlProcessor,
  createUzinaTrajectoryScorer,
  evaluateTriageRules,
  getOrCreateCachedUzinaDockerSandbox,
  getUzinaSandboxCacheSize,
  mapDecisionStatusToFeedbackScore,
  recordDecisionObservabilityFeedback,
  registerUzinaMaintenanceSchedules,
  resolveUzinaLocalSandboxIsolation,
  runDurableDatasetExperiment,
  runUzinaHarnessAudit,
  runUzinaTrajectoryEvalsWithMastra,
  verifyFactoryWebhookSignature,
} from "../src/index.js";

function createMockModel() {
  return new MastraLanguageModelV2Mock({
    provider: "mock",
    modelId: "mock-model",
    doGenerate: async () => ({
      rawCall: { rawPrompt: null, rawSettings: {} },
      finishReason: "stop",
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      content: [{ type: "text", text: "ok" }],
      warnings: [],
    }),
  });
}

describe("Wave 3 Consolidada — Slices 46, 47 e 48", () => {
  describe("Slice 46 — Observabilidade, CompositeStore, Guardrails e Evals", () => {
    test("MastraCompositeStore separa domínios pesados quando telemetryDatabaseUrl é informado", async () => {
      const store = createMastraStorage({
        dataDir: ":memory:",
        telemetryDatabaseUrl: ":memory:",
      });
      expect(store.id).toBe("uzina-mastra-composite");
      const domains = "stores" in store ? store.stores : undefined;
      expect(domains?.observability).not.toBeUndefined();
      expect(domains?.datasets).not.toBeUndefined();
      expect(domains?.experiments).not.toBeUndefined();
      expect(domains?.memory).not.toBe(domains?.observability);
      await store.close();
    });

    test("createUzinaObservabilityConfig configura retainStorageExporterOnPlatform e SensitiveDataFilter", () => {
      const obs = createUzinaObservabilityConfig({
        extraSensitiveFields: ["customSecret"],
      });
      const instance = obs.getInstance("uzina");
      expect(instance).not.toBeUndefined();
      const cfg = instance?.getConfig();
      expect(cfg?.serviceName).toBe("uzina-studio");
      expect(cfg?.retainStorageExporterOnPlatform).toBe(true);
      expect(
        cfg?.spanOutputProcessors?.some((p) => p.name === "sensitive-data-filter")
      ).toBe(true);
    });

    test("createUzinaInputProcessors preserva índices [0..1] para slice26 e adiciona PII/TokenCostControl", () => {
      const inputProcs = createUzinaInputProcessors({
        enablePiiDetector: true,
        tokenCostControl: {
          maxCostUsd: 5,
          hasObservabilityAggregateStorage: true,
        },
      });
      expect(inputProcs[0]?.id).toBe("uzina-prompt-injection-guard");
      expect(inputProcs[1]?.id).toBe("uzina-secret-redaction");
      expect(inputProcs.some((p) => p.id === "uzina-pii-detector")).toBe(true);
      expect(
        createUzinaTokenCostControlProcessor({
          maxCostUsd: 5,
          hasObservabilityAggregateStorage: false,
        })
      ).toBeNull();

      const outputProcs = createUzinaOutputProcessors({
        enablePiiDetector: true,
        enableSystemPromptScrubber: true,
        enableBatchParts: true,
        batchPartsSize: 200,
      });
      expect(outputProcs.some((p) => p.id === "uzina-system-prompt-scrubber")).toBe(
        true
      );
      expect(outputProcs.some((p) => p.id === "batch-parts")).toBe(true);
    });

    test.each([
      { status: "approved" as const, expectedScore: 1 },
      { status: "changes_requested" as const, expectedScore: 0.5 },
      { status: "rejected" as const, expectedScore: 0 },
    ])(
      "mapeia decisão $status para score $expectedScore no addFeedback",
      async ({ status, expectedScore }) => {
        expect(mapDecisionStatusToFeedbackScore(status)).toBe(expectedScore);
        let receivedScore: number | undefined;
        const res = await recordDecisionObservabilityFeedback({
          traceId: "trace-123",
          decisionStatus: status,
          mastra: {
            observability: {
              addFeedback: async (input: { feedback: { score?: number } }) => {
                receivedScore = input.feedback.score;
              },
            },
          },
        });
        expect(res.recorded).toBe(true);
        expect(receivedScore).toBe(expectedScore);
      }
    );

    test("captureFailureTraceToDatasetScoped redige segredos e PII antes de gravar no dataset", async () => {
      let savedInput: unknown = null;
      const res = await captureFailureTraceToDatasetScoped({
        datasetName: "uzina-failures",
        failureKind: "verifier_rejection",
        deliverableId: "11111111-1111-4111-8111-111111111111",
        actorRole: "builder",
        reason: "Falha com sk-secret-123, CPF 123.456.789-00 e dev@empresa.com",
        knownSecrets: ["sk-secret-123"],
        mastra: {
          datasets: {
            get: async () => ({
              addItem: async (item) => {
                savedInput = item.input;
              },
            }),
          },
        },
      });
      expect(res.persistedToMastraDataset).toBe(true);
      expect(res.sanitizedReason).not.toContain("sk-secret-123");
      expect(res.sanitizedReason).not.toContain("123.456.789-00");
      expect(res.sanitizedReason).not.toContain("dev@empresa.com");
      expect(JSON.stringify(savedInput)).toContain("[REDACTED_CPF]");
    });

    test("createUzinaTrajectoryScorer, runDurableDatasetExperiment e compareUzinaExperiments detectam regressão", async () => {
      const scorer = createUzinaTrajectoryScorer();
      expect(scorer.id).toBe("uzina-trajectory-gates");

      const report = await runUzinaTrajectoryEvalsWithMastra({
        datasetName: "uzina-golden",
        experimentId: "exp-1",
      });
      expect(report.passed).toBe(true);
      expect(report.totalItems).toBeGreaterThanOrEqual(4);

      const durableReport = await runDurableDatasetExperiment({
        datasetName: "uzina-golden",
        experimentName: "exp-durable",
      });
      expect(durableReport.durable).toBe(true);

      const regressed = compareUzinaExperiments({
        baselineId: "base",
        candidateId: "cand-bad",
        baselineScores: [1, 1, 1],
        candidateScores: [1, 0, 1],
      });
      expect(regressed.regressionDetected).toBe(true);
      expect(regressed.improved).toBe(false);
    });
  });

  describe("Slice 47 — Docker Sandbox, Build Secrets e stopWhen defensivo", () => {
    test("UzinaDockerSandbox gerencia cache por deliverableId, snapshot e template BuildKit sem vazar segredo", async () => {
      const tpl = createUzinaDockerRepoTemplate({
        secretIds: ["npm_token"],
      });
      expect(tpl.usesBuildSecretsOnly).toBe(true);
      expect(tpl.dockerfile).toContain("--mount=type=secret,id=npm_token");
      expect(tpl.dockerfile).not.toContain("ARG npm_token");
      expect(tpl.dockerfile).not.toContain("ENV npm_token");

      const cacheKey = "deliv-cache-test";
      const sb1 = getOrCreateCachedUzinaDockerSandbox(
        cacheKey,
        () =>
          new UzinaDockerSandbox({
            id: "sb-1",
            workspacePath: process.cwd(),
            sandboxCacheKey: cacheKey,
          })
      );
      const sb2 = getOrCreateCachedUzinaDockerSandbox(cacheKey, () => sb1);
      expect(sb1).toBe(sb2);
      await sb1.snapshot();
      expect(sb1.getSnapshotMetadata().capturedAt).not.toBeNull();
      expect(clearUzinaSandboxCache(cacheKey)).toBe(true);
      expect(getUzinaSandboxCacheSize()).toBe(0);

      expect(["none", "bwrap", "seatbelt"]).toContain(
        resolveUzinaLocalSandboxIsolation("auto")
      );
    });

    test("createSafeStopWhen absorve exceções sem quebrar o stream", () => {
      const safe = createSafeStopWhen(() => {
        throw new Error("falha simulada no predicado");
      });
      expect(safe({})).toBe(false);
    });
  });

  describe("Slice 48 — Supervisor, Prompt Blocks, Signals, Schedules e Harness Audit", () => {
    test("assertNotSelfApproval bloqueia builder e mesma sessão, e Supervisor configura delegation hooks", () => {
      expect(() =>
        assertNotSelfApproval({ actorRole: "builder", action: "approve_pr" })
      ).toThrow(AntiSelfApprovalError);

      expect(() =>
        assertNotSelfApproval({
          actorRole: "qa_appsec",
          builderSessionId: "sess-1",
          reviewerSessionId: "sess-1",
        })
      ).toThrow(AntiSelfApprovalError);

      const mockModel = createMockModel();
      const mkAgent = (id: string) =>
        new Agent({ id, name: id, instructions: id, model: mockModel });
      const supervisor = createUzinaAgencySupervisor({
        model: mockModel,
        agents: {
          discovery: mkAgent("discovery"),
          architect: mkAgent("architect"),
          ux: mkAgent("ux"),
          builder: mkAgent("builder"),
          verifier: mkAgent("verifier"),
        },
      });
      expect(supervisor.id).toBe("uzina-agency-supervisor");
      const defaultOpts = supervisor.getDefaultOptions();
      expect(defaultOpts.delegation?.enableResultReferences).toBe(true);
      expect(defaultOpts.delegation?.includeSubAgentToolResultsInModelContext).toBe(
        false
      );
    });

    test("UzinaPromptBlocksManager gerencia draft -> published -> rollback e erros de versão ausente", () => {
      const mgr = new UzinaPromptBlocksManager();
      expect(() => mgr.publish("inexistente")).toThrow(/não encontrado/);
      expect(() => mgr.rollback("inexistente")).toThrow(/versão anterior/);
      mgr.saveDraft({
        id: "arch-playbook",
        role: "software_architect",
        content: "Projeto {{projectName}} | Segredo {{ignoredKey}}",
      });
      expect(() => mgr.rollback("arch-playbook")).toThrow(/versão anterior/);
      expect(mgr.getActive("arch-playbook", false)).toBeNull();
      const pub1 = mgr.publish("arch-playbook");
      expect(pub1.status).toBe("published");

      mgr.saveDraft({
        id: "arch-playbook",
        role: "software_architect",
        content: "v2 {{projectName}}",
      });
      mgr.publish("arch-playbook");
      const rolled = mgr.rollback("arch-playbook");
      expect(rolled.content).toContain("Projeto {{projectName}}");

      const rendered = mgr.renderControlled(
        "arch-playbook",
        { projectName: "Uzina", ignoredKey: "LEAK" },
        { allowedKeys: ["projectName"] }
      );
      expect(rendered).toContain("Projeto Uzina");
      expect(rendered).not.toContain("LEAK");
    });

    test("HMAC webhook, replay guard, triage rules, schedules e harness audit", async () => {
      const secret = "whsec-test-123";
      const body = JSON.stringify({ hello: "world" });
      const sig = `sha256=${crypto
        .createHmac("sha256", secret)
        .update(body)
        .digest("hex")}`;

      expect(
        verifyFactoryWebhookSignature({
          rawBody: body,
          signatureHeader: sig,
          secret,
        })
      ).toBe(true);
      expect(
        verifyFactoryWebhookSignature({
          rawBody: body,
          signatureHeader: "sha256=0000",
          secret,
        })
      ).toBe(false);

      const guard = new FactoryWebhookReplayGuard(60_000);
      expect(guard.checkAndMark("deliv-1", 1000)).toBe(true);
      expect(guard.checkAndMark("deliv-1", 2000)).toBe(false);
      // Após expirar TTL (1000 + 60_000 = 61_000), mesmo deliveryId volta a ser aceito
      expect(guard.checkAndMark("deliv-1", 62_000)).toBe(true);

      const blockedTriage = evaluateTriageRules(
        {
          deliveryId: "d-blocked",
          eventType: "issues.labeled",
          repository: "uzina/app",
          authorLogin: "stranger",
          labels: ["uzina-auto", "spam"],
          severity: "high",
          title: "Issue bloqueada",
          body: "",
          receivedAt: new Date().toISOString(),
          signatureVerified: true,
        },
        [
          {
            id: "r1",
            name: "Auto Plan",
            trustedAuthors: ["maintainer"],
            requiredLabels: ["uzina-auto"],
            blockedLabels: ["spam"],
            minSeverity: "medium",
            action: "auto_plan",
            priority: 10,
          },
        ]
      );
      expect(blockedTriage.action).toBe("needs_clarification");
      expect(blockedTriage.matchedRuleId).toBeNull();

      const triage = evaluateTriageRules(
        {
          deliveryId: "d-1",
          eventType: "issues.labeled",
          repository: "uzina/app",
          authorLogin: "maintainer",
          labels: ["uzina-auto"],
          severity: "high",
          title: "Corrigir bug",
          body: "",
          receivedAt: new Date().toISOString(),
          signatureVerified: true,
        },
        [
          {
            id: "r1",
            name: "Auto Plan",
            trustedAuthors: ["maintainer"],
            requiredLabels: ["uzina-auto"],
            blockedLabels: [],
            minSeverity: "medium",
            action: "auto_plan",
            priority: 10,
          },
        ]
      );
      expect(triage.action).toBe("auto_plan");

      const registered: string[] = [];
      const schedRes = await registerUzinaMaintenanceSchedules(
        {
          schedules: {
            register: async ({ id }) => {
              registered.push(id);
            },
          },
        },
        [
          {
            id: "weekly-entropy",
            kind: "entropy",
            cron: "0 3 * * 1",
            enabled: true,
            projectId: null,
          },
        ]
      );
      expect(schedRes.registeredIds).toEqual(["weekly-entropy"]);
      expect(registered).toEqual(["uzina-maint-entropy-weekly-entropy"]);

      const auditReject = await runUzinaHarnessAudit({
        baselineExperimentId: "base",
        candidateExperimentId: "cand-regressed",
        baselineScores: [1, 1, 1],
        candidateScores: [1, 0, 1],
      });
      expect(auditReject.decision).toBe("reject_regression");
      expect(auditReject.regressionDetected).toBe(true);

      const auditAccept = await runUzinaHarnessAudit({
        baselineExperimentId: "base",
        candidateExperimentId: "cand-better",
        baselineScores: [0.5, 1, 1],
        candidateScores: [1, 1, 1],
      });
      expect(auditAccept.decision).toBe("accept_draft");
      expect(auditAccept.improved).toBe(true);
    });
  });
});
