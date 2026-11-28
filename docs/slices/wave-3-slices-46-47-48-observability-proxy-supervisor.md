# Dossiê Consolidado — Wave 3: Slices 46, 47 e 48

> **Branch:** `feat/wave-3-slices-46-47-48-observability-proxy-supervisor`  
> **Plano Mestre:** `docs/planos/plano-mestre-evolucao-agentes-v3-slices-43-50.md`  
> **Conformidade Apache 2.0:** `node scripts/check-no-ee.mjs` = `0` (zero módulos `@mastra/*-ee` / `ee/`)

---

## 1. Escopo Entregue por Slice

### Slice 46 — Observabilidade, `MastraCompositeStore`, Guardrails & Trace-Driven Evals
- **Contratos (`@uzina/contracts`):** `TraceFeedbackRatingSchema`, `TraceSummaryItemSchema`, `TraceSummaryResponseSchema`, `DatasetRegressionReportSchema`, `ExperimentComparisonSummarySchema` em `packages/contracts/src/agent-evals.ts`.
- **Storage Composto (`packages/mastra-runtime/src/storage.ts`):** `MastraCompositeStore` opt-in via `MASTRA_TELEMETRY_DATABASE_URL` roteando `observability`, `datasets` e `experiments` para store secundário mantendo `memory`/`workflows` no principal.
- **Observabilidade (`packages/mastra-runtime/src/observability.ts` & `service.ts`):** `Observability` com `MastraStorageExporter({ strategy: "auto" })`, `retainStorageExporterOnPlatform: true` (Gotcha #2), `SensitiveDataFilter` completo, `recordDecisionObservabilityFeedback` (`approved -> 1`, `changes_requested -> 0.5`, `rejected -> 0`) e `getFinopsTraceSummaryScoped`.
- **Processors (`packages/mastra-runtime/src/processors.ts`):** `PIIDetector` + fallback LGPD, `SystemPromptScrubber`, `BatchPartsProcessor` (`batchSize: 200`), `TokenCostControl` (com guard de `getMetricAggregate` — Gotcha #6) e `ResponseCache` (preservando `inputProcs[0..1]` para compatibilidade `slice26`).
- **Traces → Datasets → Evals:** `captureFailureTraceToDatasetScoped` (`evals/trace-dataset-bridge.ts`) com `extractTrajectoryFromTrace` + redação de segredos/PII; `createUzinaTrajectoryScorer` (`createScorer`), `runUzinaTrajectoryEvalsWithMastra`, `runDurableDatasetExperiment` (`durable: true`) e `compareUzinaExperiments` (`compareExperiments` / `isRegression`).
- **Web & FinOps (`apps/web`):** `GET /api/finops/traces/summary` + seção **"Observabilidade, Feedback & Experimentos"** em `/app/finops` (`finops-dashboard.tsx`) + handler MSW.

### Slice 47 — Zero-Trust Credential Proxy, `UzinaDockerSandbox`, `createDurableAgent` & `timeTravel`
- **Zero-Trust Credential Proxy (`packages/opencode-bridge/src/credential-proxy.ts` & `transport.ts`):** `EgressCredentialProxy` escutando exclusivamente em `127.0.0.1:0`, `dummyToken` aleatório validado com `timingSafeEqual`, proteção anti-SSRF no upstream, injeção de credencial real apenas no egresso e limpeza garantida em `close()`.
- **Docker Sandbox & Build Secrets (`packages/mastra-runtime/src/docker-workspace-sandbox.ts`):** `UzinaDockerSandbox` sobre `MastraSandbox` + `DockerExecutionWorkspace`, cache reutilizável por `deliverableId` limpo em `stage_finalize`, `createUzinaDockerRepoTemplate` (exclusivamente `--mount=type=secret`), e `resolveUzinaLocalSandboxIsolation`.
- **Resiliência & Loops (`workspace-adapter.ts`, `service.ts`):** `createDurableAgent` opt-in (feature flag `UZINA_DURABLE_BUILDER` / `durableBuilderEnabled`), `createSafeStopWhen` com `try/catch` defensivo (Gotcha #8), `eagerToolExecution: true`, `run.timeTravel()` em `changes_requested` tratando `WORKFLOW_TIME_TRAVEL_ALREADY_CLAIMED` (`409 WORKFLOW_TIME_TRAVEL_CONFLICT`), e `recoverActiveRunsOnBoot()`.

### Slice 48 — Supervisor, Prompt Blocks (`@mastra/editor`), Signals/Triage, Schedules & `uzina harness audit`
- **Supervisor & Anti-Autoaprovação (`packages/mastra-runtime/src/supervisor-agency.ts`):** `createUzinaAgencySupervisor` (`agents` + `delegation` + `enableResultReferences: true`), `AntiSelfApprovalError` / `assertNotSelfApproval` (Builder nunca aprova próprio código), e `createGoalDrivenBuilderVerifierLoop`.
- **Prompt Blocks (`packages/mastra-runtime/src/prompt-blocks.ts`):** `UzinaPromptBlocksManager` usando `@mastra/editor@0.17.2` (Apache-2.0, zero `/ee`) com `draft` → `published` → `rollback` e interpolação controlada por `allowedKeys`.
- **Signals, Triage, Schedules & BackgroundTasks:** `factory-signals.ts` (`WebhookSignalProvider`, `TaskSignalProvider`, `verifyFactoryWebhookSignature` HMAC-SHA256, `FactoryWebhookReplayGuard`, `evaluateTriageRules`, `registerUzinaMaintenanceSchedules`), `POST /api/webhooks/factory`, e `createUzinaBackgroundTasksConfig` integrado em `service.ts`.
- **Meta-Harness (`evals/harness-optimizer.ts` & `apps/cli/src/cli.ts`):** `runUzinaHarnessAudit` comparando baseline vs candidato com `compareUzinaExperiments()` e subcomando `uzina harness audit [--project <id>] [--apply-draft-pr] [--json]`.
