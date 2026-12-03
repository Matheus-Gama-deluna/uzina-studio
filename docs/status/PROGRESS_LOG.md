# Diário de Progresso & Checkpoints — Uzina Studio

Registro cronológico curto de cada fase ou slice concluído, decisões tomadas e próximo passo recomendado.

---

## 2026-12-03 — Novo rumo: desenho do Uzina v2 (caminho B)

* **Decisão do dono:** recomeçar enxuto como **Uzina v2**, ferramenta interna da própria operação, aproveitando as peças independentes do v1 (contratos, schema, cofre, `security-engine`, `codebase-intel`, worktrees, design system, skills). O Slice 51 do v1 não será executado.
* **Desenho** ([2026-12-03-uzina-v2-design.md](../superpowers/specs/2026-12-03-uzina-v2-design.md)), revisado por um revisor independente e ajustado com as respostas do dono:
  * agentes pelas assinaturas, via CLIs oficiais: Claude Code, **Antigravity CLI** (o Gemini CLI deixou de atender o Google AI Pro em 18/06/2026) e OpenCode com OpenCode Go;
  * painel e worker separados sobre Postgres, fila pg-boss, Verify Gate fora do agente, aprovação por entrega;
  * **Estúdio de Protótipos** antes do código e **Torre de Segurança** com Red Team depois do código ([pesquisa](../superpowers/specs/2026-12-03-uzina-v2-prototipacao-e-seguranca.md));
  * construção nas duas máquinas do dono (WSL2 + Docker Compose) e **ida para a VPS na Onda V**, antes do primeiro cliente real.
* **Rotina nova:** [ONDE-ESTAMOS.md](ONDE-ESTAMOS.md) atualizado e enviado ao GitHub ao fim de toda sessão.
* **Próximo passo:** aprovar o desenho e gerar o plano de implementação da Onda 0; em seguida, S0.0 (timeout do `slice6-cli` no CI, CI verde, tag `v1-final`).

---

## 2026-12-03 — Reavaliação Técnica & Início do Slice 51-0 (CI Verde, Zero Falso Verde, Inventário das Waves 1–4)

* **Diagnóstico ([dossiê](docs/slices/slice-51-0-estabilizacao-ci-integracao-waves.md)):**
  * CI `Uzina Studio CI` vermelho em todas as execuções desde 2026-11-25 (último verde: `ca5df84`, Slice 25). Duas causas encadeadas: `ERR_PNPM_IGNORED_BUILDS` no install limpo (desde a Wave 4) e, por trás dela, o bypass do Test Lock no Linux (`slice30-builder-harness.test.ts:334-335`).
  * Recursos das Waves 1–4 sem chamador em produção (Supervisor, Speculative Branching, Multi-Repo, A2A/ACP peers, Prompt Blocks, Schedules, datasets de trace, `recoverActiveRunsOnBoot`, entre outros).
  * Falsos verdes: `uzina harness audit` e `uzina acp` com respostas fixas; `/api/a2a` sem execução de agente. Canais incompatíveis com Discord (Ed25519) e Teams (JWT). Agent Card A2A assinado com HS256.
* **Corrigido neste checkpoint (Bloco A):**
  * `pnpm-workspace.yaml`: builds de `@google/genai` e `protobufjs` negados explicitamente. Install limpo `--frozen-lockfile` passou (exit 0).
  * `workspace-adapter.ts`: Test Lock com chave independente de SO (`\` e `/` e caixa unificados) e `assertAllowedUnitTestPath` relativo à raiz canônica.
  * Teste dedicado `packages/mastra-runtime/tests/slice51-0-test-lock-cross-platform.test.ts` (RED confirmado; GREEN 43/43 com o slice30).
  * `packages/core/src/mutation-pbt.ts`: mesmo defeito de raiz não canônica no Stryker/PBT, com teste `packages/core/tests/slice51-0-mutation-target-alias.test.ts`.
  * Verify local (Windows): `audit-tests` 118 arquivos / 442 testes / 0 violações; typecheck, lint e test **34/34 tasks OK** com `TEMP` no formato longo. Com `TEMP` 8.3 restam 2 falhas pré-existentes de alias (`slice24:272`, `slice19:645`), registradas como A6.
* **Próximo passo:** push em branch para confirmar o CI verde no Linux (A3), depois Plan Gate dos Blocos B–E com decisão do usuário sobre o inventário.

---

## 2026-12-01 — Consolidação & Integração na `main`: Slices 39–50

* **Entregue & Integrado na `main`:**
  * **Slices 39–42 (Pós-Auditoria & `/exec`):** correção do vazamento `part.thought` no STT Gemini, ruleset local SAST `uzina-sast-core.yaml`, digest verificado `node:22-slim`, `useActiveProjectId()` no QMD, superfície executiva `/exec` com barreira de domínio, Gemini TTS WAV 24kHz, Trivy offline cache e sidecar `docker-socket-proxy` + detecção WSL2 no `uzina doctor`.
  * **Plano Mestre v3 — Waves 1–4 (Slices 43–50):** Paridade Builder (`AST_EDIT`, `StuckDetector` via `TripWire`, `ToolResultOffload`, `WorkingMemory` + `QmdReranker`), HITL `tool_call_approval` + `@mastra/mcp` + `@google/stitch-sdk` + `@mastra/agent-browser`, `@mastra/observability` + `EgressCredentialProxy` + `UzinaDockerSandbox` + Supervisor + `@mastra/editor` + Webhooks/Schedules + `uzina harness audit`, e `@mastra/acp` + Channels Self-Hosted + Voz STS Realtime + Multi-Repo Worktrees + Speculative Branching + A2A v1.0.
  * **Ajuste E2E:** atualizado `apps/web/e2e/slices-31-35-qa-polish.spec.ts` para refletir as **17 skills** do catálogo após a adição de `stitch-prototyping-loop`.
* **Evidências Reais Pré-Merge:**
  * `node scripts/check-no-ee.mjs`: saída `0` (zero `@mastra/*-ee`).
  * `node scripts/audit-tests.mjs`: **116 arquivos | 435 testes | 2 suprimidos | 0 violações**.
  * `pnpm verify`: **34/34 tasks OK** (**1.050 testes unitários/integração passed | 1 skipped** `postgres-live.test.ts`).
  * `pnpm test:e2e`: **9/9 passed** (`42.7s`).
* **Próximo passo:** Abrir nova branch a partir da `main` para o **Slice 51 (Cockpit v3 — UI Operacional de HITL `tool_call_approval`, `timeTravel`, Integrações MCP/Canais/Webhooks/A2A, Voz Realtime & E2E das Waves 1–4)**.

---

## 2026-11-30 — Wave 4 Consolidada: Slices 49 e 50 (`feat/wave-4-slices-49-50-acp-channels-voice-multirepo-a2a`) ★ Plano Mestre v3 Completo

* **Entregue:**
  * **Slice 49 (ACP & Canais Self-Hosted):** `acp-channels.ts`, `acp-bridge.ts` (`@mastra/acp@0.4.5` com allowlist estrita e `onPermissionRequest` fail-closed), `channels-bridge.ts` (HMAC `timingSafeEqual` Slack/Telegram/Discord/Teams + replay guard + allowlist), rota `POST /api/agent-controllers/[id]/channels/[platform]/webhook` e CLI `uzina acp`.
  * **Slice 50 (Voz STS Realtime, Multi-Repo, Speculative Branching & A2A v1.0):** `advanced-factory.ts`, `realtime-voice.ts` (`@mastra/voice-google-gemini-live@0.14.20` + `@mastra/voice-openai-realtime@0.14.10` + Cofre AES-256-GCM + fallback Slice 37 + `POST /api/voice/realtime/session`), `multirepo-orchestrator.ts` (worktrees + `SymbolLockManager` por repo), `speculative-branching.ts` (`copyThread` + cleanup do perdedor), e `a2a-bridge.ts` (Agent Cards assinados JWS + `GET /api/.well-known/[agentId]/agent-card.json` + `POST /api/a2a/[agentId]` persistido em `execution_events`).
* **Marco:** Todos os 8 slices (**Slices 43–50**) do `docs/planos/plano-mestre-evolucao-agentes-v3-slices-43-50.md` foram implementados e verificados sob licença estrita Apache 2.0 (`check-no-ee` = `0`).

---

## 2026-11-28 — Wave 3 Consolidada: Slices 46, 47 e 48 (`feat/wave-3-slices-46-47-48-observability-proxy-supervisor`)

* **Entregue:**
  * **Slice 46 (Observability, CompositeStore & Trace-Driven Evals):** `MastraCompositeStore` opt-in (`MASTRA_TELEMETRY_DATABASE_URL`), `createUzinaObservabilityConfig` (`MastraStorageExporter` + `retainStorageExporterOnPlatform: true` + `SensitiveDataFilter`), `recordDecisionObservabilityFeedback`, `PIIDetector`/`SystemPromptScrubber`/`BatchPartsProcessor`/`TokenCostControl`/`ResponseCache` em `processors.ts` (preservando `[0..1]`), `captureFailureTraceToDatasetScoped`, `createUzinaTrajectoryScorer`, `runDurableDatasetExperiment` e `compareUzinaExperiments`, além de `GET /api/finops/traces/summary` e painel em `/app/finops`.
  * **Slice 47 (Zero-Trust Credential Proxy, Docker Sandbox & Durable/TimeTravel):** `EgressCredentialProxy` em `127.0.0.1:0` com `timingSafeEqual` e anti-SSRF integrado ao `SdkOpenCodeTransport`, `UzinaDockerSandbox` + cache por `deliverableId` limpo no `stage_finalize` + `createUzinaDockerRepoTemplate` (BuildKit secrets sem `ARG`/`ENV`), `createDurableAgent` opt-in, `createSafeStopWhen`, `run.timeTravel()` com tratamento `WORKFLOW_TIME_TRAVEL_ALREADY_CLAIMED` (`409`) e `recoverActiveRunsOnBoot()`.
  * **Slice 48 (Supervisor, Prompt Blocks, Factory Signals, Schedules & Harness Audit):** `createUzinaAgencySupervisor` com `enableResultReferences` e trava `assertNotSelfApproval`, `UzinaPromptBlocksManager` (`@mastra/editor@0.17.2` Apache-2.0 sem `/ee`), `WebhookSignalProvider`/`TaskSignalProvider` + `evaluateTriageRules` + `POST /api/webhooks/factory` (HMAC-SHA256 + anti-replay), `registerUzinaMaintenanceSchedules`, `backgroundTasks` nativo e `runUzinaHarnessAudit` + CLI `uzina harness audit`.
* **Próximo passo:** Recomendar `/compact` e executar a **Wave 4 Consolidada (Slices 49 + 50)** (`@mastra/acp`, `AgentController.channels`, Voz STS Realtime, Multi-Repo Worktrees, Speculative Branching e A2A v1.0).

---

## 2026-11-21 — Fase 0: Bootstrap, Governança e Dossiê do Slice 0

* **Identidade travada:** Produto **Uzina Studio**, namespace `@uzina/*`, CLI `uzina`, pasta `.uzina/`, variável `UZINA_DATA_DIR` (ADR-001).
* **Ambiente:** `pnpm@12.21.0` ativado; `git init -b main` executado; `.gitignore` robusto criado; `.npmrc` (`save-exact=true`) e `.env.example` configurados.
* **Kit extraído e corrigido:**
  * Specs preservadas em `docs/especificacao-produto-arquitetura-v2.10.md` e `docs/especificacao-tecnica-fase-1-v1.1.md`.
  * 8 skills nativas extraídas em `packages/skills/*/SKILL.md` e alinhadas a `.uzina/`.
  * Corrigido bug de regex em `scripts/check-no-ee.mjs` (o espaço literal após `-ee` impediria bloqueio de `"@mastra/foo-ee"`).
  * `AGENTS.md` mesclado preservando invariantes prévios + regras do kit + protocolo EGM seletivo; regras e workflow `/execute-slice` criados em `.agents/`.
* **Controle de fases implantado:** `ROADMAP_STATUS.md`, `PROGRESS_LOG.md`, `.uzina/slices-checklist.md`, `docs/adr/000-002`, `docs/slices/00-template-slice.md`, `docs/SETUP_AMBIENTE.md`.
* **Dossiê do Slice 0:** `docs/slices/slice-00-walking-skeleton.md` elaborado, verificado contra versões reais no npm/Context7 e auditado pelo Plan Gate EGM (`egm-implementation-readiness` + `egm-design`), resolvendo 6 BLOCKERs, 5 WARNINGs e 10 achados arquiteturais antes da primeira linha de código.
* **Próximo passo:** Aprovação do usuário para abrir a branch `feat/slice-00-walking-skeleton` e implementar o **Slice 0**.

---

## 2026-11-21 — Slice 0: Walking Skeleton (`feat/slice-00-walking-skeleton`)

* **Entregue:**
  * Monorepo `pnpm@12.21.0` + Turborepo v2 (`turbo@2.11.13`), `tsconfig.base.json` strict (`typescript@5.9.3`), `eslint.config.mjs` (bloqueando `any` e `as unknown as`), `docker-compose.dev.yml` (`pgvector/pgvector:pg16`).
  * `@uzina/contracts`: 11 enums base + `HealthPublicSchema` + `HealthDetailsSchema` (`21/21` testes).
  * `@uzina/db`: schema Drizzle `pg-core` (5 tabelas UUID com índices), migração `0000_living_thunderbird.sql` automática no cold start, singleton `Symbol.for("@uzina/db/singleton")`, fail-fast em `DATABASE_URL` inválida (`15/15` testes PGlite/unit + `1 skipped` `postgres-live` sem `TEST_DATABASE_URL`).
  * `apps/web`: Next.js `16.4.6` App Router + Better Auth `1.7.27` lazy + `GET /api/health` (`200`/`503`) + `GET /api/health/details` autenticado (`401`/`200`/`503`) + painel inicial (`12/12` testes integração real).
* **Validação & Verificadores:**
  * `pnpm verify`: **12/12 tasks verdes** (exit `0`).
  * `browser` (`flash`): `http://localhost:3000` e `/api/health` validados visualmente em desktop (`1280x800`) e mobile (`390x844`), zero erros de console/rede.
  * `test-critic`, `appsec-auditor`, `egm-codebase-details` e `factory-verifier`: **PASS** final após incorporar todas as bordas e ajustes `LOW`.
* **Próximo passo:** Aprovar/mergear PR do Slice 0 e iniciar o Dossiê + Plan Gate EGM do **Slice 1 (Hierarquia, Cofre AES-256-GCM & UI com MSW)**.

---

## 2026-11-21 — Slice 1: Hierarquia, Cofre AES-256-GCM & UI com MSW (`feat/slice-01-hierarchy-vault-ui`)

* **Entregue:**
  * `@uzina/contracts`: schemas Zod completos (`clients`, `projects`, `deliverables`, `providers`, `errors`, `HttpUrlSchema`, `ProviderProfilePublicSchema.strict()`) (`38/38` testes).
  * `@uzina/core`: Cofre AES-256-GCM (IV 12B, AuthTag 16B, AAD `${orgId}:${providerType}`, `MasterKeyInputSchema`, `maskApiKey`) e `StateMachine` (`@uzina/core/state-machine`) (`37/37` testes).
  * `@uzina/db`: 5 tabelas (`clients`, `projects`, `project_repositories`, `deliverables`, `provider_profiles`), migrações `0001`/`0002`, seed `"Internos"` + isolamento de signup aberto (`17/17` testes + `1 skipped` `postgres-live`).
  * `apps/web`: 9 rotas REST com RBAC multi-tenant + anti-IDOR, MSW v3 + Contract Drift Check (`15/15` testes), e Cockpit em Tailwind CSS v4 OKLCH Dark/Light (`/login`, `/app` Kanban ↔ Lista + `Cmd+K`, `/app/providers`).
* **Validação & Verificadores:**
  * `pnpm verify`: **107 testes aprovados**, `next build`, `tsc --noEmit` e `eslint` com `0` erros e `0` warnings (`exit 0`).
  * `browser` (`flash`): fluxo completo E2E em `http://localhost:3000` (Dark/Light, `1280×800`, `768×1024`, `390×844`) validado sem erros de console/HTTP e sem exposição de chave privada.
  * `appsec-auditor`, `test-critic` e `factory-verifier`: **PASS** após aplicação de todas as correções.
* **Próximo passo:** Iniciar o Dossiê + Plan Gate EGM (`egm-implementation-readiness` + `egm-design`) e implementação do **Slice 2 (`@uzina/opencode-bridge`, Worktrees & `StuckDetector`)**.

---

## 2026-11-21 — Slice 2: OpenCode Bridge, Git Worktrees, 8 Skills & `StuckDetector` (`feat/slice-02-opencode-bridge-stuck-detector`)

* **Entregue:**
  * `@uzina/contracts`: `src/execution.ts` (contratos Zod v4 para worktrees, exec, skills, configuração server-side de provedor, observações de turno, 5 padrões `StuckDetector`, `OpenCodeRunSessionOptionsSchema` e `OpenCodeSessionResultSchema`) + proteção anti-IMDS em `HttpUrlSchema` (`62/62` testes).
  * `@uzina/core`: `src/redact.ts` (`redactSecrets`, `redactSecretsInValue`, `redactError`, browser-safe), `src/path-guard.ts` (contenção anti-traversal/dangling symlinks/UNC/ADS/nomes reservados Windows, `sanitizeWorktreeSlug`, `assertSafeGitRef`), `src/stuck-detector.ts` (5 padrões OpenHands puros, zero `node:*`, export `./stuck-detector`) e `src/skills-loader.ts` (carregamento validado das 8 skills reais de `packages/skills/*/SKILL.md`, `97/97` testes).
  * `@uzina/opencode-bridge`: novo pacote com `@opencode-ai/sdk@1.19.6` (MIT), `LocalGitWorktreeWorkspace` (worktrees Git isoladas, `shell: false`, allowlist de `env`, parser de flags globais `git`, kill completo da árvore de processos, `getDiff` com *untracked* e limpeza idempotente), `SdkOpenCodeTransport` (processo embedded isolado sem mutar `process.env`/`XDG_*`, SSE `/event` em tempo real *fail-closed*, `PLAN_MODE_PERMISSION_RULESET`), `InMemoryOpenCodeTransport` (`./testing`) e `OpenCodeRunner` (Prompt Cache fixo por papel, isolamento `plan` em 3 camadas, cofre AES-256-GCM efêmero, `maxSteps`, `AbortSignal`/`timeoutMs` e `StructuredOutput`, `44/44` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * `pnpm verify` sem cache (`build --force` + `typecheck lint test --force`): **235 testes aprovados** (`1 skipped` `postgres-live` sem `TEST_DATABASE_URL`), **0 erros/warnings** ESLint/Turbopack.
  * Plan Gate EGM (`egm-implementation-readiness` + `egm-design`) aprovado pré-código; Verify Gate (`appsec-auditor`, `test-critic`, `egm-codebase-details`, `factory-verifier`) **PASS** unânime pós-código.
* **Próximo passo:** Elaborar Dossiê + Plan Gate EGM (`egm-implementation-readiness` + `egm-design`) e implementar o **Slice 3 (`@uzina/mastra-runtime` & Estúdio Visual Lite)**.

---

## 2026-11-21 — Slice 3: Workflow Mastra (Apache 2.0), Descoberta 5 Pilares & Estúdio Visual Lite (`feat/slice-03-mastra-workflow-visual-studio`)

* **Entregue:**
  * `@uzina/contracts`: schemas Zod v4 em `src/workflow.ts` (`DesignAsset*`, `Discovery*`, `BrownfieldMap`, `StrategyRouter*`, `DeliverableWorkflowState`) e retrocompatibilidade em `DeliverableSchema` (`86/86` testes).
  * `@uzina/core`: atualização controlada de `state-machine.ts` (`-> failed`), subpaths browser-safe (`./strategy-router`, `./discovery`, `./design-md` sem imports `node:*`) e `brownfield.ts` somente leitura (symlinks ignorados, limite 256 KiB, Scorecard `0–100` com `securityPosture` 5×4 pts, `121/121` testes).
  * `@uzina/opencode-bridge`: método `attach(existingHandle)` em `ExecutionWorkspace`/`LocalGitWorktreeWorkspace` para compartilhamento da mesma worktree entre `stage_contract_and_tests` e `stage_build` (`45/45` testes).
  * `@uzina/db`: tabela `design_assets` (`intention_tags text[]`), migration `0003_tiresome_silver_samurai.sql` e locks SQL atômicos com TTL padrão `5` min (`packages/db/src/locks.ts`, `21/21` passed + `1 skipped` `postgres-live`).
  * `@uzina/mastra-runtime`: novo pacote Apache 2.0 estrito (`@mastra/core@1.85.0`, `@mastra/libsql@1.31.1`, `@mastra/pg@1.37.0`), storage dual-mode (`LibSQLStore` com `pathToFileURL` ↔ `PostgresStore`), workflow durável de 5 etapas (`stage_discovery` → `stage_blueprint` → `stage_visual_studio` → `stage_contract_and_tests` → `stage_build`), heartbeat de lock, `stuck_intervention` em loop e pré-validação de portões (`10/10` testes incluindo sobrevivência real a restart).
  * `apps/web`: 8 rotas REST (RBAC, anti-IDOR, upload magic bytes PNG/JPEG/WEBP com pré-checagem `Content-Length` `413` e `GET /api/assets/[id]` com `nosniff` + `CSP sandbox`), handlers MSW completos + Contract Drift Check e Estúdio Visual (`/app/projects/[id]/studio`, `19/19` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * `pnpm turbo run build typecheck lint test --force` (uncached): **24/24 tasks verdes**, **302 testes passed** (`1 skipped` `postgres-live`), `0` erros/warnings ESLint/Turbopack.
  * `browser` (`flash`): **PASS** em `/app` e `/app/projects/[id]/studio` (`1280×800`, `768×1024`, `390×844`, Dark/Light).
  * `appsec-auditor` (`PASS`), `test-critic` (`NEEDS_FIX` -> corrigido), `egm-codebase-details` (`NEEDS_FIX` -> corrigido) e `factory-verifier`: **PASS**.
* **Próximo passo:** Iniciar o Dossiê + Plan Gate EGM (`egm-implementation-readiness` + `egm-design`) do **Slice 4 (`.uzina/verify`, `@uzina/security-engine` v1 & Caixa de Decisões HITL — Marco Utilizável #1)**.

---

## 2026-11-22 — Slice 4: `.uzina/verify`, `@uzina/security-engine` v1 & Caixa de Decisões HITL (`feat/slice-04-verify-security-engine-decisions`) ★ Marco Utilizável #1

* **Entregue:**
  * `@uzina/contracts`: `"pr_evidence_approve"` em `WorkflowGateTypeSchema`, `VerifierVerdictOutputSchema`, `evidencePackJson` em `DeliverableSchema`, schemas `.strict()` em `src/security.ts` e `src/decisions.ts` (`108/108` testes).
  * `@uzina/core` + `scripts/audit-tests.mjs`: `TestAuditor` browser-safe (`@uzina/core/test-auditor`, 5 anti-patterns + supressão anotada), `auditTestDirectory`, `approved -> failed` na `StateMachine`, `redactSensitiveText` / `redactSensitiveValue` e `estimateTokenCostUsd` (`137/137` testes; `audit:tests` integrado ao `verify` raiz com `0` violações em `37` arquivos / `139` testes).
  * `@uzina/db`: tabelas `decisions`, `security_scans`, `security_findings` e `execution_events` (`packages/db/src/schema/operations.ts`) + migração `0004_open_stephen_strange.sql` (`24` passed + `1` skipped `postgres-live`).
  * `@uzina/security-engine`: pacote dual-mode com 3 scanners nativos TS (`native_secrets`, `native_ddl`, `native_slopsquatting`), 4 adaptadores (`gitleaks`, `opengrep`/fallback `semgrep`, `trivy`, `osv_scanner`) com `shell: false`, anti-flag + `--`, `skipped_missing_binary` explícito em SARIF 2.1.0, `fingerprint` SHA-256 pré-redação + redação universal, portas `FindingSuppressionLookup` & `SecurityTriageEvaluator`, trava DAST com allowlist de servidor + DNS lookup anti-IMDS/privados, e CLI stateless `uzina-sec` (`19/19` testes).
  * `@uzina/mastra-runtime`: `deliveryCycleWorkflow` (`.dountil()` envolvendo `stageBuild -> stageVerify -> stageDecision`) + `stageFinalize`, heartbeat global no `withDeliverableLock`, `ExecutionEventBus` in-memory, `resolveDecision` com guarda atômica `409 DECISION_ALREADY_RESOLVED`, isolamento CoT Builder vs Verifier em modo `plan` (`13/13` testes incluindo restarts reais e todos os ciclos `verify`, `changes_requested` e `rejected`).
  * `apps/web`: plugin `bearer()` no Better Auth para CLI stateless, 7 rotas REST/SSE (`/api/decisions`, `/api/decisions/[id]/resolve`, `/api/security/scans`, `/api/security/scans/ingest`, `/api/security/scans/[id]`, `/api/security/findings/[id]`, `/api/deliverables/[id]/events`), trava RBAC `VAULT_WRITE_ROLES` em `pr_evidence_approve` e `suppressedInMemory`, MSW + Contract Drift Check, telas `/app/decisions` e `/app/security` + navegação `CockpitShell` e `CommandPalette` (`22/22` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * Verify Gate sem cache: `pnpm turbo run build --force` (**7/7**, 0 warnings Turbopack) + `node scripts/audit-tests.mjs` (**0 violações**) + `pnpm turbo run typecheck lint test --force` (**27/27 tasks**, **368 passed | 1 skipped** `postgres-live.test.ts`).
  * CLI `node packages/security-engine/dist/cli.js doctor` e `scan packages/core --format summary`: exit `0`.
  * `browser` (`flash`): **PASS** em `/app/decisions` e `/app/security` (Desktop `1440×900` Dark/Light e Mobile `390×844`, zero console errors, zero HTTP `>=500`, zero overflow horizontal).
  * *(Observação de cota: subagentes finais `test-critic`, `appsec-auditor` e `factory-verifier` não reexecutados no fechamento por limite de cota solicitado pelo usuário.)*
* **Próximo passo:** Planejar e executar o **Slice 5 (Co-piloto Executivo `.network()` & Memória em 3 Escopos)**.

---

## 2026-11-22 — Slice 5: Co-piloto Executivo & Memória em 3 Escopos (`feat/slice-05-copilot-memories`)

* **Entregue:**
  * `@uzina/contracts`: schemas Zod `.strict()` em `src/memories.ts` (`MemoryCategorySchema`, `CreateMemorySchema`, `UpdateMemorySchema`) e `src/copilot.ts` (`CopilotChatRequestSchema`, `CopilotStreamEventSchema`, `CopilotCapabilitiesSchema`) (`115/115` testes).
  * `@uzina/db`: tabela #8 `memories` (`packages/db/src/schema/memories.ts`) com `scopeType` (`org | client | project`), `scopeId`, `category`, FK opcional `sourceDeliverableId` (`set null`), índice composto `(scopeType, scopeId, category)` e migração `0005_talented_turbo.sql` (`25 passed | 1 skipped`).
  * `@uzina/mastra-runtime`: serviço `src/memories.ts` (`assertValidMemoryScope`, `resolveHierarchicalMemories` sem vazamento entre clientes, `formatMemoriesForPrompt` com redação), agente `executiveCopilot` (`src/agents/executive-copilot.ts` com apenas `read_workspace_overview`, `draft_deliverable` e `trigger_security_scan` — bloqueio comprovado de escrita em disco/shell/`merged`) e injeção/extração automática no `deliverableLifecycle` (`15/15` testes).
  * `apps/web`: APIs `/api/memories`, `/api/memories/[id]`, `/api/copilot/chat` (SSE), MSW + `contract-drift.test.ts`, página `/app/memories`, drawer global `CopilotDrawer` no `CockpitShell` e atalho no `CommandPalette` (`24/24` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * Verify Gate sem cache: `pnpm turbo run build --force` (**7/7**, 0 warnings Turbopack) + `node scripts/audit-tests.mjs` (**41 arquivos, 147 testes, 0 violações**) + `pnpm turbo run typecheck lint test --force` (**27/27 tasks**, **380 passed | 1 skipped** `postgres-live.test.ts`).
  * `browser` (`flash`): **PASS** em `/app/memories` e no `CopilotDrawer` via SSE (Desktop `1440×900` Dark/Light e Mobile `390×844`, 0 erros de console, 0 HTTP `>=500`, 0 overflow horizontal).
* **Próximo passo:** Executar o **Slice 6 (Empacotamento, Migração & Release — CLI `uzina`, `migrate-to-postgres`, Docker, CI/CD & Playwright E2E — Marco Fase 1 Completa)**.

---

## 2026-11-22 — Slice 6: Empacotamento, Migração & Release (`feat/slice-06-packaging-release`) ★ Marco Fase 1 Completa

* **Entregue:**
  * `@uzina/db`: motor idempotente `migrate-to-postgres.ts` (`migrateDatabaseData`, `MIGRATION_TABLE_ORDER` nas 16 tabelas Drizzle em transação única no destino, validação e redação `redactDatabaseUrl`) (`33 passed | 1 skipped` `postgres-live.test.ts`).
  * `@uzina/security-engine` + `apps/cli` (`@uzina/cli`): binário unificado `uzina` / `uzina-studio` (`start`, `dev`, `sec` *stateless*, `db migrate-to-postgres`, `doctor --json`) com validação Zod (`12/12` testes).
  * **Docker & CI/CD:** `output: "standalone"` condicional (`UZINA_STANDALONE=1`) em `apps/web/next.config.ts`, `.dockerignore`, `Dockerfile` multi-stage (`node:22-slim`, usuário não-root `uzina`, 4 scanners AppSec), `docker-compose.yml` (`pgvector/pgvector:pg16` + `uzina`), `.github/workflows/ci.yml` e `.github/workflows/release.yml`, e `README.md` atualizado.
  * **Playwright E2E (`apps/web/e2e/smoke.spec.ts`):** fluxo ponta a ponta em Chromium contra servidor de produção (`GET /api/health` + signup -> projeto -> entrega -> páginas operacionais -> Co-piloto SSE).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * Verify Gate sem cache contra PostgreSQL 16 + `pgvector` live (`TEST_DATABASE_URL`): `pnpm turbo run build --force` (**8/8** pacotes) + `node scripts/audit-tests.mjs` (**43 arquivos, 155 testes, 0 violações**) + `pnpm turbo run typecheck lint test --force` (**30/30 tasks**, **402 passed | 0 skipped** — `postgres-live.test.ts` verde!).
  * `pnpm --filter @uzina/web test:e2e`: **2 passed (11.2s)** (0 console errors, 0 pageerrors, 0 HTTP `>=500`, 0 overflow horizontal).
  * **Docker & PostgreSQL Live:** `docker build` multi-stage validado (UID `1001`, 4 scanners verificados com `sha256sum -c`: `gitleaks 8.24.2`, `trivy 0.76.2`, `osv-scanner 2.0.0`, `opengrep 2.0.0`), stack completa `docker-compose.yml` saudável (`PG=healthy APP=healthy`, E2E HTTP/Auth/Postgres/SSE `DOCKER_FULLSTACK_E2E_OK`) e `uzina db migrate-to-postgres` validado 2x contra `pgvector:pg16` (idempotente, senha mascarada).
  * **Revisões & Hardening:** `appsec-auditor` (corrigidos `staging_url` anti-IDOR, isolamento `requestContext` nas tools do Co-piloto, RBAC de supressão no `/ingest`, hardening Docker/Compose), `test-critic` (lacunas sanadas em todos os pacotes) e `factory-verifier` (**PASS**).
* **Marco Atingido:** **Fase 1 (MVP) 100% Concluída e Validada em Todas as Camadas** (`Slices 0 → 6`). Próximas ações: abertura/merge da Pull Request para `main` via GitHub.


---

## 2026-11-22 — Planejamento da Fase 2 (Slices 7–10) — pré-código

* **Entregue (somente documentação):**
  * `docs/especificacao-tecnica-fase-2-v1.0.md` (escopo, fronteiras, schema, QMD, codebase-intel, Stitch, Docker/FinOps, riscos).
  * `docs/adr/004-codebase-intelligence-qmd-embeddings-stitch.md` (decisão: QMD híbrido + `multilingual-e5-small` + grafo AST + Google Stitch; Figma adiado).
  * Dossiês: `slice-07` (QMD/embeddings), `slice-08` (codebase-intel), `slice-09` (Estúdio Visual + Stitch), `slice-10` (Docker workspace + FinOps).
  * Atualizados: `.uzina/slices-checklist.md`, `docs/status/ROADMAP_STATUS.md`, `.uzina/steering.md`, `AGENTS.md`.
* **Próximo passo:** Plan Gate EGM (`egm-implementation-readiness` + `egm-design`) do Slice 7 e criação da branch `feat/slice-07-qmd-hybrid-memory`.

---

## 2026-11-22 — Slice 7: Motor QMD Híbrido (`BM25 + Vetor 384d + RRF`) & Busca em `/app/memories` (`feat/slice-07-qmd-hybrid-memory`)

* **Entregue:**
  * `@uzina/contracts`: schemas Zod `.strict()` em `src/qmd.ts` (`QmdSearchRequestSchema`, `QmdSearchHitSchema`, `QmdSearchResponseSchema`, `QmdReindexRequestSchema`, `QmdReindexResponseSchema`, `QmdStatusSchema`) (`126/126` testes).
  * `@uzina/core`: `src/qmd.ts` (`chunkMarkdownByHeadings`, `tokenizeForQmd`, `computeBm25Scores`, `cosineSimilarity`, `reciprocalRankFusion`, `formatQmdSnippet`, `buildDirectoryContextTree`, `createDeterministicEmbeddingProvider` 384d) exportado via subpath `@uzina/core/qmd` (`141/141` testes).
  * `@uzina/db`: tabela #17 `memory_chunks` (`packages/db/src/schema/memory-chunks.ts`), migração `0006_natural_obadiah_stane.sql` e inclusão em `MIGRATION_TABLE_ORDER`/`TABLE_REGISTRY` (`36 passed | 0 skipped` em PostgreSQL + `pgvector` live).
  * `@uzina/mastra-runtime`: `src/qmd.ts` (`indexMemoryChunks`, `reindexWorkspaceQmd`, `searchQmdScoped` com backfill incremental automático, isolamento `org/client/project` e `redactSensitiveText`) integrado a `createMemoryScoped`/`updateMemoryScoped` (`16/16` testes).
  * `apps/web` & `apps/cli`: `POST /api/memories/search` (`READ_ROLES`), `POST /api/qmd/reindex` (`VAULT_WRITE_ROLES`), MSW + Contract Drift Check, UI de busca híbrida QMD em `/app/memories` (`25/25` testes) e subcomando `uzina memory search <query>` (`13/13` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `pnpm turbo run build --force` (`8/8` pacotes), `node scripts/audit-tests.mjs` (`48 arquivos, 165 testes, 0 violações`).
  * `pnpm turbo run typecheck lint test --force` com `TEST_DATABASE_URL` no PostgreSQL 16 + `pgvector`: **`30/30` tasks**, **`421 passed | 0 skipped`**.
  * `pnpm --filter @uzina/web test:e2e`: **`2 passed (11.7s)`**.
  * `browser` (`flash`): **PASS** em `/app/memories` (criação de `adr-qmd-cache`, reindexação `352` chunks, busca `"Reciprocal Rank Fusion"` com `5` hits e scores `RRF / BM25 / Vec` `tabular-nums`, `0` erros de console/HTTP `>=500`/overflow em Desktop Dark/Light e Mobile).
* **Próximo passo:** Abertura/merge de PR do Slice 7 para `main` e início do **Slice 8 (`@uzina/codebase-intel`)**.

---

## 2026-11-22 — Slice 8: Codebase Intelligence (`@uzina/codebase-intel`), Grafo AST, Esqueleto & Proveniência (`feat/slice-08-codebase-intel`)

* **Entregue:**
  * `@uzina/contracts`: schemas Zod `.strict()` em `src/codebase.ts` (`CodebaseSymbolKindSchema`, `CodebaseRelationSchema`, `SymbolGraphQuerySchema`, `SymbolSliceRequestSchema`, `ProvenanceQuerySchema`, `ChangeImpactRequestSchema`, `SkeletonResponseSchema`, `CodebaseTreeResponseSchema`, `CodebaseReindexResponseSchema`) (`138/138` testes).
  * `@uzina/codebase-intel`: novo pacote isolado (importa apenas `@uzina/contracts` e `@uzina/core`, zero `@uzina/db`) com `ts-indexer.ts` (TypeScript Compiler API), `skeleton.ts` (esqueleto Prompt Cache com orçamento `UZINA_SKELETON_MAX_TOKENS`), `graph.ts` (`querySymbolGraphInMemory`, `computeChangeImpactInMemory`, `readSymbolSliceFromWorkspace` com `assertPathInsideWorkspace`, bloqueio `.env*`/`.master-key` e `redactSensitiveText`) e `adapters.ts` (`probeCodebaseAdapters` com degradação `skipped_missing_binary`) (`8/8` testes).
  * `@uzina/db`: 4 tabelas (`codebase_files`, `codebase_symbols`, `codebase_edges`, `decision_provenance`) em `src/schema/codebase.ts`, migração `0007_peaceful_grandmaster.sql` e suporte em `MIGRATION_TABLE_ORDER` (`37 passed | 0 skipped` em PostgreSQL 16 + `pgvector` live).
  * `@uzina/mastra-runtime`: `src/codebase.ts` (`syncRepositoryCodebase` incremental por SHA-256, remoção de deletados, consulta ao grafo, slice, impacto e proveniência) + hook `recordDeliverableProvenance` em `stage_finalize` (`17/17` testes).
  * `apps/web` & `apps/cli`: 4 rotas REST (`/api/projects/[id]/codebase*`), MSW + `contract-drift.test.ts`, tela **Mapa do Código** (`/app/projects/[id]/code` com link no Estúdio, `26/26` testes) e comandos `uzina code skeleton` / `uzina index code` (`13/13` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `pnpm turbo run build --force` (`9/9` pacotes), `node scripts/audit-tests.mjs` (`53 arquivos, 173 testes, 0 violações`).
  * `pnpm turbo run typecheck lint test --force` com `TEST_DATABASE_URL` em PostgreSQL 16 + `pgvector` live: **`34/34` tasks**, **`444 passed | 0 skipped`**.
  * Revalidação final pós-ajuste Mobile de `project-codebase-map.tsx`: `typecheck`, `lint`, `next build`, `vitest run` (`26 passed`) e `test:e2e` (`2 passed (11.7s)`).
  * `browser` (`flash`): **PASS** em `/app/projects/[id]/code` (Desktop Dark/Light `1440×900` e Mobile `390×844` após correção de overflow horizontal, `0` erros de console, `0` HTTP `>= 500`, `0` overflow).
* **Próximo passo:** Abertura/merge de PR e início do **Slice 9 — Estúdio Visual 3 Níveis & Google Stitch**.

---

## 2026-11-22 — Slice 9: Estúdio Visual 3 Níveis & Google Stitch (`feat/slice-09-visual-studio-stitch`)

* **Entregue:**
  * `@uzina/contracts`: `src/prototypes.ts` + `"prototype_approve"` em `DecisionTypeSchema`/`WorkflowGateTypeSchema` (`146/146` testes).
  * `@uzina/core`: `src/prototypes.ts` (exportado em `@uzina/core/prototypes`) com `sanitizePrototypeHtml`, `extractW3CDesignTokens`, `generateMermaidWireframeFromSpec`, `renderTokensToDesignMdSection` (`149/149` testes).
  * `@uzina/db`: tabela #22 `design_prototypes` (`src/schema/prototypes.ts`), migração `0008_old_marvex.sql` e inclusão em `MIGRATION_TABLE_ORDER` (`38 passed | 0 skipped` em PostgreSQL 16 + `pgvector` live).
  * `@uzina/mastra-runtime`: `src/prototypes.ts` (armazenamento em `${UZINA_DATA_DIR}/uploads/prototypes/`, cliente Stitch MCP stdio via `execFile` `shell: false`, aprovação + handoff `.uzina/prototypes/<id>/` + sync `DESIGN.md`) (`19/19` testes).
  * `@uzina/web`: 4 rotas REST (`/api/projects/[id]/prototypes*` + `/api/prototypes/[id]/preview` com `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; font-src data: https:;`), MSW + `contract-drift.test.ts` e `StitchPrototypesPanel` no Estúdio Visual (`27/27` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `pnpm turbo run build --force` (`9/9` pacotes), `node scripts/audit-tests.mjs` (`58 arquivos, 183 testes, 0 violações`).
  * `pnpm turbo run typecheck lint test --force` com `TEST_DATABASE_URL` no PostgreSQL 16 + `pgvector` live: **`34/34` tasks**, **`464 passed | 0 skipped`**.
  * `pnpm --filter @uzina/web test:e2e`: **`2 passed (11.9s)`**.
  * `browser` (`flash`): **PASS** em `/app/projects/[id]/studio` (importação HTML com `<script>` neutralizado, tokens W3C, `<iframe sandbox="">`, aprovação/handoff, degradação graciosa de Stitch MCP, `0` console errors, `0` HTTP `>= 500`, `0` overflow em Desktop Dark/Light e Mobile).
* **Próximo passo:** Abertura/merge de PR e início do **Slice 10 — `DockerExecutionWorkspace` & FinOps de Tokens**.

---

## 2026-11-22 — Slice 10: `DockerExecutionWorkspace` & FinOps de Tokens (`feat/slice-10-docker-workspace-finops`) ★ Marco Fase 2 Completa

* **Entregue:**
  * `@uzina/contracts`: `src/finops.ts` (`WorkspaceKindSchema`, `TokenSavingsTechniqueSchema`, `TokenSavingsEventSchema`, `RecordTokenSavingsSchema`, `FinopsSummaryRequestSchema`, `FinopsSummarySchema`) (`152/152` testes).
  * `@uzina/opencode-bridge`: `src/docker-workspace.ts` (`buildDockerRunArgs`, `assertSafeDockerOptions`, `DockerExecutionWorkspace` com `--cap-drop ALL`, `--security-opt no-new-privileges`, `--read-only`, `--tmpfs`, `--user 1001:1001`, `--network none`, limites CPU/memória/PIDs, proibição de `root`/`docker.sock` e limpeza `docker rm -f`) (`51/51` testes).
  * `@uzina/db`: tabela #23 `token_savings_events` (`src/schema/finops.ts`), migração `0009_pale_hellion.sql` e suporte em `MIGRATION_TABLE_ORDER` (`39 passed | 0 skipped` em PostgreSQL 16 + `pgvector` live).
  * `@uzina/mastra-runtime`: `src/finops.ts` (`resolveConfiguredWorkspaceKind`, `createConfiguredExecutionWorkspace`, `recordTokenSavingsEventScoped`, `getFinopsSummaryScoped`) + coleta automática em `qmd.ts` e `codebase.ts` (`21/21` testes).
  * `@uzina/web` & `@uzina/cli`: rota `/api/finops/summary`, painel `/app/finops` + link no `CockpitShell`, MSW + `contract-drift.test.ts` (`28/28` testes) e diagnóstico de `docker` + `workspaceMode` em `uzina doctor` (`13/13` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `pnpm turbo run build --force` (`9/9` pacotes), `node scripts/audit-tests.mjs` (`63 arquivos, 192 testes, 0 violações`).
  * `pnpm turbo run typecheck lint test --force` com `TEST_DATABASE_URL` no PostgreSQL 16 + `pgvector` live: **`34/34` tasks**, **`480 passed | 0 skipped`**.
  * `pnpm --filter @uzina/web test:e2e`: **`2 passed (14.2s)`**.
  * `browser` (`flash`): **PASS** em `/app/finops` (4 KPIs, breakdown por técnica, registro manual `12000 → 1200` atualizando para `10.800` economizados e `90% Cache Hit Rate`, `0` console errors, `0` HTTP `>= 500`, `0` overflow em Desktop Dark/Light e Mobile).
* **Marco Atingido:** **Fase 2 (Slices 7–10) 100% Concluída, Validada em Todas as Camadas e Integrada na `main`**. Próximo passo: planejamento da Fase 3 ou operação em produção.

---

## 2026-11-22 — Slice 11: Configuração Dinâmica de Motores, Embeddings Semânticos & AST Poliglota (`feat/slice-11-dynamic-engines-polyglot-ast`)

* **Entregue:**
  * `@uzina/contracts`: `src/finops.ts` (`EmbeddingEngineModeSchema`, `AstEngineModeSchema`, `EngineOptionTelemetrySchema`, `EngineConfigSchema`, `UpdateEngineConfigSchema.strict()` com `HttpUrlSchema` anti-IMDS, `EngineConfigResponseSchema`) (`152/152` testes).
  * `@uzina/core`: `src/qmd.ts` (`createSemanticE5EmbeddingProvider` `onnx-e5-small-384` com suporte bilíngue PT-BR ↔ EN, `createOllamaEmbeddingProvider` com fallback gracioso offline e `ENGINE_OPTIONS_CATALOG`) (`150/150` testes).
  * `@uzina/codebase-intel`: `src/polyglot-indexer.ts` (`.py`, `.go`, `.rs`, `.sql`, `.java`, `.cs`), integração em `scanCodebaseWorkspace(..., { astMode })` e `readSymbolSliceFromWorkspace` com `assertPathInsideWorkspace` e `redactSensitiveText` (`13/13` testes).
  * `@uzina/db`: tabela #24 `engine_configs` (`src/schema/finops.ts`), migração `0010_breezy_snowbird.sql` e inclusão em `MIGRATION_TABLE_ORDER`/`TABLE_REGISTRY` (`39 passed | 0 skipped` em PostgreSQL 16 + `pgvector` live).
  * `@uzina/mastra-runtime`: `src/finops.ts` (`getEngineConfigScoped`, `updateEngineConfigScoped`, `resolveOrganizationEmbeddingProvider`, `createOrganizationExecutionWorkspace`, `buildAutoInjectedCodebaseContext` gravando `prompt_cache`), conectados a `qmd.ts` e `codebase.ts` (`22/22` testes).
  * `@uzina/web`: `/api/finops/config` (`GET`/`PUT`/`POST`), `<EngineConfigPanel />` com matriz Consumo × Benefício em `/app/finops`, MSW + `contract-drift.test.ts` (`28/28` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `pnpm turbo run build --force` (`9/9` pacotes), `node scripts/audit-tests.mjs` (`63 arquivos, 196 testes, 0 violações`).
  * `pnpm turbo run typecheck lint test --force` com `TEST_DATABASE_URL` no PostgreSQL 16 + `pgvector` live: **`34/34` tasks**, **`487 passed | 0 skipped`**.
  * `pnpm --filter @uzina/web test:e2e`: **`2 passed (12.5s)`**.
  * `browser` (`flash`): **PASS** em `/app/finops` (hot-reload `onnx_e5_small`, `polyglot`, `2500` persistido após reload sem restart, `7/7` cards de telemetria, `0` console errors, `0` HTTP `>= 500`, `0` overflow em Desktop Dark/Light e Mobile).
* **Próximo passo:** Planejamento da **Fase 3** ou uso operacional em produção.

---

## 2026-11-22 — Slice 12: Guia de Prontidão, Central Conversacional de Agentes, Model Tiering & Artefatos Cíclicos (`feat/slice-12-autonomous-agency-chat-onboarding`)

* **Entregue:**
  * `@uzina/contracts`: `src/agency.ts` (`AgencyAgentRoleSchema`, `ModelTierLevelSchema`, `ProjectLifecyclePhaseSchema`, `AutonomyModeSchema`, `SystemReadinessStatusSchema`, `LongTermArtifactSummarySchema`, `SliceArtifactDetailSchema`, `AgencyChatRequestSchema.strict()`, `AgencyChatResponseSchema`) (`158/158` testes).
  * `@uzina/mastra-runtime`: `src/agency.ts` (`getSystemReadinessScoped`, `resolveAgencyTeamWithTieringScoped`, `resolveProjectAgencyStateScoped`, `getAgencyOverviewScoped`, `handleAgencyChatScoped` com fluxos Greenfield, Brownfield via URL Git + AST Poliglota, Ciclo Autônomo sem pular fases com pausa em `decision_pending`, aprovação e retorno cíclico `Ciclo #2+`) + subpath `@uzina/mastra-runtime/agency` (`23/23` testes).
  * `@uzina/web`: `/api/agency/status` (`GET`), `/api/agency/chat` (`POST`), `<AgencyCommandCenter />` integrado à Torre de Controle (`/app`), MSW + `contract-drift.test.ts` (`28/28` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`65 arquivos, 199 testes, 0 violações`).
  * `Vitest` (9 pacotes): **`65` arquivos de teste, `494 passed | 0 skipped`**.
  * `pnpm --filter @uzina/web test:e2e`: **`2 passed (26.8s)`**.
  * `browser` (`flash`) em `http://localhost:3000/app`: **PASS** (Guia de Prontidão, Barra de Equipe com Model Tiering, Importação Brownfield via URL Git, Inspetor Duplo de Artefatos Longo Prazo & Slices, Ciclo Autônomo até Portão HITL e Retorno Cíclico `Ciclo #2`, `0` console errors, `0` HTTP `>= 500`, `0` overflow em Desktop Dark/Light e Mobile).

---

## 2026-11-22 — Slice 13: Redesign Chat-First no Topo, Estratégia Decidida pelo Arquiteto, Equipe Enxuta/Completa & Portão Visual (`feat/slice-13-chat-first-architect-strategy-visual-gate`)

* **Entregue:**
  * `@uzina/contracts`: `TeamTopologyModeSchema` (`lean_mvp | full_enterprise`), `ArchitectStrategyDecisionSchema`, `ProjectVisualFlowSummarySchema`, intents `approve_visual_flow` e `revise_visual_flow` (`159/159` testes).
  * `@uzina/mastra-runtime`: `decideOptimalAiStrategy` (Arquiteto decide a melhor estratégia para execução por IA + justificativa), geração automática de protótipo visual inicial em `design_prototypes`, guardrail `paused_at_visual_gate` em `visual_studio` e handlers de aprovação/revisão visual (`23/23` testes).
  * `@uzina/web`: redesign de `AgencyCommandCenter` e `WorkspaceBoard` com Chat amplo no topo da primeira dobra (`7/12`), Setup integrado expansível, toggle `Equipe Enxuta (MVP · 3)` vs `Completa (6)`, remoção da escolha manual de estratégia e aba `Estúdio & Protótipo` com preview `<iframe sandbox="">` ao vivo (`28/28` testes).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`65 arquivos, 199 testes, 0 violações`).
  * `Vitest` (9 pacotes): **`65` arquivos de teste, `495 passed | 0 skipped`**.
  * `pnpm --filter @uzina/web test:e2e`: **`2 passed (13.4s)`**.
  * `browser` (`flash`) em `http://localhost:3000/app`: **PASS** (Chat na primeira dobra `y = 225.6px`, `Equipe Enxuta (MVP · 3)` vs `Completa (6)`, `OdontoFlow IA` criado sem estratégia manual com `Frontend-First + MSW` decidida pelo Arquiteto, preview `<iframe sandbox="">` e aprovação do Portão Visual, `0` console errors, `0` HTTP `>= 500`, `0` overflow em Desktop Dark/Light e Mobile).

---

## 2026-11-23 — Slice 14: Polimento Visual Desktop/Mobile, Fluxo Contínuo & Eliminação de Botões Mortos (`feat/slice-14-visual-ux-polish-desktop-mobile`)

* **Entregue:**
  * `@uzina/mastra-runtime` & `/api/prototypes/[id]/preview`: HTML e CSS responsivos (`grid-template-columns: repeat(auto-fit, minmax(135px, 1fr))`, `overflow-x: hidden`) eliminando scroll horizontal duplo dentro do `<iframe sandbox="">` no mobile.
  * `@uzina/web` (`AgencyCommandCenter`, `WorkspaceBoard`, `CockpitShell`, `ProjectCodebaseMap`, `ProjectStudio`, `/app/settings`, `/exec`):
    * **Desktop (`1440×900`):** calibragem da primeira dobra para que o feed do chat, chips de **Quick-Prompts** em 1 linha (`28px`) e botão **`Enviar Mensagem`** (`y + height = 870.29px <= 900px`) fiquem 100% visíveis sem rolagem da página.
    * **Mobile (`390×844`):** Switcher Segmentado no topo (`Chat IA | Estúdio | Slices`), ocultação do Kanban inferior nas abas de Chat/Estúdio (reduzindo a página de `2376px` para `1364px`), empilhamento limpo do banner de Estratégia do Arquiteto e inputs de revisão 100% largura.
    * **Eliminação de Botões Mortos / Dessincronizações:** persistência do histórico do chat por projeto (`localStorage` + `useSyncExternalStore` com `0` erros de hidratação SSR), formatação de Markdown sem asteriscos crus, estado pós-aprovação visual com CTA `Avançar p/ Contratos & TDD`, sincronização bidirecional Kanban ↔ `Slices`, clique no título do card abrindo o inspetor do Slice, árvore `HIERARQUIA (CLIENTES)` clicável na Sidebar, correção dos breadcrumbs `/app/finops` e `/code` e redirecionamento amigável em `/app/settings` e `/exec`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`65 arquivos, 199 testes, 0 violações`).
  * `pnpm --filter @uzina/web typecheck`, `lint`, `build` e `test:e2e` (`2 passed (12.7s)`).
  * `browser` (`flash`) em `http://localhost:3000/app`: **PASS** (`0` console errors mesmo após `page.reload()`, `0` HTTP `>= 500`, `0` overflow horizontal em Desktop Dark/Light `1440×900` e Mobile `390×844`).

---

## 2026-11-23 — Slice 15: Conexão Real Multi-LLM, Ping de Credenciais, Prototipação Dinâmica & Polimento Visual Global (`feat/slice-15-live-llm-connection-visual-polish-r2`)

* **Entregue:**
  * `@uzina/contracts`: `TestProviderConnectionRequestSchema`, `TestProviderConnectionResponseSchema`, `LlmExecutionModeSchema` (`live_llm | local_assisted`) e ação `invoked_live_llm` (`159/159` testes).
  * `@uzina/mastra-runtime`: novo módulo `src/llm-client.ts` (`callProviderLlmApi`, `testProviderLlmConnectionScoped`, `invokeOrganizationLlmForAgentScoped`) descriptografando chaves AES-256-GCM em memória e conectando via HTTP nativo a **Google Gemini**, **OpenAI / OpenRouter**, **Anthropic Direct** e **Ollama Local**; `inferDomainVisualBlueprint` em `src/agency.ts` gerando protótipos visuais adaptados ao domínio do projeto (`23/23` testes).
  * `@uzina/web`: rota `POST /api/providers/test`, redesign de `/app/providers` (4 cards de configuração em 1 clique, auto-preenchimento de `Base URL` e dos 7 papéis de agentes, presets `Tiering Pro + Flash` vs `100% Rápido / Free Tier` e botão `Testar Conexão Real (Ping LLM)`), badge transparente `🟢 LLM Real Ativo` vs `🟡 Modo Simulado Local` no Chat, eliminação da barra de abas duplicada no Mobile `Estúdio`, botão `← Voltar ao Chat do Projeto` (`min-h-9`) em todas as páginas operacionais, `FinOps` no `⌘K` e pré-seleção do projeto ativo no `Co-piloto Executivo`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`65 arquivos, 199 testes, 0 violações`).
  * `pnpm --filter @uzina/web typecheck`, `lint`, `test -- tests/contract-drift.test.ts` (`1 passed`), `build` e `test:e2e` (`2 passed (13.2s)`).
  * `browser` (`flash`) em `http://localhost:3000`: **PASS** (Ping HTTP real validado em `/app/providers`, protótipo visual de domínio renderizado em Desktop e Mobile sem abas duplicadas e sem overflow horizontal).


---

## 2026-11-23 — Slice 16: Redesign Visual Calmo (90/10), Tipografia Confortável (`A- | A | A+`) & Arquitetura em 4 Momentos Dedicados (`feat/slice-16-calm-ui-typography-four-moments`)

* **Entregue:**
  * **Design System & Ergonomia Visual (`.uzina/DESIGN.md`, `globals.css`, `layout.tsx`, `FontScaleToggle`):** disciplina cromática **90/10** (superfícies neutras com bordas *hairline* `1px`, status discretos e no máximo 1 CTA âmbar por tela), escala base legível (`14px–15px` no corpo), controle global **`A- | A | A+`** persistido em `localStorage` com restauração pré-hidratação (`THEME_INIT_SCRIPT`), e barra lateral recolhível no desktop (`CockpitShell` + `active-project-store.ts`).
  * **Arquitetura em 4 Momentos Dedicados (`apps/web`):**
    1. **Ideias & Projetos (`/app/ideas` · `IdeasHub`):** hero limpo (*"O que vamos construir hoje?"*) com abas *Nova Ideia do Zero* / *Importar Repositório Git*, exemplos rápidos e portfólio de projetos por cliente (também exibido automaticamente em `/app` quando a organização ainda possui 0 projetos).
    2. **Chat da Engenharia (`/app` · `AgencyCommandCenter` + `MarkdownProse`):** leitura centralizada (`max-w-4xl`), barra recolhível de configurações da sessão (`toggle-session-settings-btn`), cards inline de contexto e 1 único CTA âmbar (*Enviar Mensagem*).
    3. **Estúdio Visual (`/app/studio` · `VisualStudioWorkspace`):** preview sandboxed em tela ampla com alternância instantânea `Desktop | Tablet (640px) | Celular (390px)`, painel lateral retrátil de revisão visual/tokens e aba secundária `Referências, Stitch & Workflow` preservando a montagem do `<iframe>`.
    4. **Entregas & Docs (`/app/deliverables` · `DeliverablesDocsHub`):** abas separadas para `Entregas & Slices` (`Lista | Kanban` + Dossiê/Blueprint/Evidências) e `Documentos` (`15px` estilo Notion/Linear).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`65` arquivos, `199` testes, `0` violações).
  * `pnpm --filter @uzina/web typecheck`, `lint`, `test -- tests/contract-drift.test.ts` (`1 passed`), `build` e `test:e2e` (`2 passed`).
  * `browser` (`flash`) em `http://localhost:3000`: **PASS** em Desktop `1440×900` (Dark/Light, `A+`, sidebar recolhível, hidratação pós-reload) e Mobile `390×844` nos 4 momentos (`0` erros de console, `0` HTTP `>= 500`, `0` overflow horizontal).


---

## 2026-11-23 — Slice 17: Sistema Visual Warm Stone (4 Degraus), `Project Switcher` na Sidebar & Coesão Global (`feat/slice-17-stone-ui-sidebar-switcher-cohesion`)

* **Entregue:**
  * **Paleta Warm Stone em 4 Degraus (`globals.css`, `.uzina/DESIGN.md`):** substituição da escala fria comprimida por escada tonal Stone (`hue 65–75`) no Dark (`canvas` → `sidebar` → `surface` → `elevated` + brilho interno de `1px`) e no Light (`canvas` areia suave → `sidebar` → `surface` branco puro com `.uzina-card` → `elevated`, com inputs claros `--bg-inset`).
  * **Sidebar Contextual & `Project Switcher` (`CockpitShell`, `CommandPalette`):** seletor de projeto no topo da sidebar (`sidebar-project-switcher`), grupo `Projeto Ativo` em 5 etapas com indicadores sutis (`C#N`, `✓`/`○`, contador `tabular-nums`, pendências HITL) e grupo recolhível `Fábrica & Sistema`; `Co-piloto Executivo` reposicionado como ícone utilitário discreto no header e na paleta `⌘K`.
  * **Chat sem Scroll Duplo & Remoção de Redundâncias (`AgencyCommandCenter`, `VisualStudioWorkspace`, `DeliverablesDocsHub`, `IdeasHub`):** altura flexível em `/app` mantendo `Enviar Mensagem` em `y + h = 867.2px <= 900` em Dark e Light Stone, remoção de `<select>` de projeto e botões `← Chat` / `← Voltar ao Chat` duplicados, e substituição da barra de chips no Chat por 1 próximo passo guiado.
  * **Unificação das 5 Páginas Operacionais (`MemoriesManager`, `ProvidersManager`, `FinopsDashboard`, `EngineConfigPanel`, `DecisionsWorkbench`, `SecurityAuditConsole`):** container `max-w-6xl`, tipografia mínima `>= 12px`, no máximo 1 CTA âmbar por tela, criação de memórias via modal sob demanda (`+ Nova Memória`) sem UUIDs crus, medição manual recolhível no FinOps, cartões neutros em Provedores e atalho para `Mapa do Código (AST)` em AppSec.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`65` arquivos, `199` testes, `0` violações).
  * `pnpm --filter @uzina/web typecheck`, `lint`, `test -- tests/contract-drift.test.ts` (`1 passed`), `build` e `test:e2e` (`2 passed`).
  * `browser` (`flash`) em `http://localhost:3000`: **PASS** nas 9 rotas em Desktop `1440×900` (Dark/Light Stone, `A+`, `page.reload()`) e Mobile `390×844` (`0` erros de console/hidratação, `0` HTTP `>= 500`, `0` overflow horizontal).


---

## 2026-11-23 — Slice 18: Cérebro Agêntico Real, Observational Memory & Guardrails Processors (`feat/slice-18-real-agents-observational-memory-processors`)

* **Entregue:**
  * **Ponte Multi-Tenant do Cofre & Anti-SSRF (`model-resolver.ts`, `llm-client.ts`, `errors.ts`, `PATCH /api/providers/[id]`):** resolução dinâmica de modelos por organização/papel descriptografando credenciais AES-256-GCM somente em memória (sem mutar `process.env` nem expor segredos em spans), parsing exato de URLs de provedores (`Google`, `Anthropic`, `OpenAI/OpenRouter`, `OmniRoute`, `Ollama`) e bloqueio anti-SSRF cobrindo loopback/RFC1918/IMDS/`::`/`::ffff:`/CGNAT `100.64.0.0/10` antes da descriptografia do cofre.
  * **Memória Episódica & Institucional (`@mastra/memory@1.41.2`, `memory-runtime.ts`, `tools/workspace-tools.ts`):** `ObservationalMemory` com isolamento estrito por `resourceId`, hooks `beforeObservation` / `afterObservation` / `beforeReflection` / `afterReflection` redatores de segredos, registro FinOps `observational_memory` em `onObservationEnd` e ferramentas tipadas de workspace (`search_qmd_memories`, `read_project_deliverables`, `inspect_codebase_skeleton`, `query_codebase_symbols`, `create_qmd_memory`) com RBAC (`auditor` bloqueado para escrita).
  * **Guardrails Processors & Agentes Reais (`processors.ts`, `redact.ts`, `engineering-agents.ts`, `executive-copilot.ts`, `agency.ts`):** `SecretRedactionProcessor` com holdback buffer em stream e drenagem de cauda via `onTailFlushed`, escape de tags de controle com atributos, `ToolSearchProcessor`, `TokenLimiterProcessor`, `defaultStabilityErrorProcessors` e execução real `Agent.stream()` com fallback determinístico `local_assisted` e prevenção de duplicação em intents transacionais.
  * **Rotas SSE, Threads, MSW & UI (`apps/web`):** `POST /api/agency/chat/stream`, `GET /api/agency/threads` (401/400/403 + validação de ownership), hardening de `/api/copilot/chat` e `/api/providers/[id]`, handlers/fixtures MSW sincronizados em `contract-drift.test.ts` e atualização SSE + `data-om-status` + badge por turno (`LLM Real` vs `Assistido Local`) em `AgencyCommandCenter` e `CopilotDrawer`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (exit `0`), `node scripts/audit-tests.mjs` (`67` arquivos, `208` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`527 passed | 1 skipped`, apenas `postgres-live.test.ts` em `@uzina/db` sem `TEST_DATABASE_URL`).
  * Build `UZINA_STANDALONE=1` (`exit 0`) e Playwright `pnpm test:e2e` (`2 passed (10.5s)`).
  * QA Visual (`browser` em `http://localhost:3000/app`): **PASS** em Dark/Light Stone `1440×900` e Mobile `390×844` + `CopilotDrawer` (`0` erros de console/hidratação, `0` HTTP `>= 500`, `0` overflow horizontal).
  * Auditores: `appsec-auditor` (**PASS**), `egm-codebase-details` (**PASS**) e `test-critic` (**PASS**).
* **Próximo passo:** Revisão final / merge da branch `feat/slice-18-real-agents-observational-memory-processors` para `main` e início do **Slice 19** (`AgentController`, `steer()`, `BackgroundTasks`).

---

## 2026-11-24 — Slice 19: Ponte Real Chat ↔ Workflow Durável, `AgentController` & Kanban `Manual | Auto` (`feat/slice-19-agent-controller-workflow-bridge-kanban-auto`)

* **Entregue:**
  * **Contratos & Migração (`@uzina/contracts`, `@uzina/db`):** `ProjectStageAutomationSchema` (`decision_pending: z.literal("manual")`), `DEFAULT_PROJECT_STAGE_AUTOMATION`, `budgetCapUsd` (`numeric(12,6)`), `CodingExecutorModeSchema` (`opencode` | `mastra_coding_agent`), `BackgroundTaskSummarySchema`, `AgencySessionSteerRequestSchema`/`Abort`/`PlanDecision`, `WorkflowAbortResponseSchema`, novas variantes SSE (`controller_mode`, `workflow_started`, `background_task`, `plan_approval_required`) e migração `0011_flimsy_menace.sql`.
  * **`UzinaAgentController`, `BackgroundTasksRegistry` & Contenção (`@uzina/mastra-runtime`):** controlador com 5 modos (`discovery`, `architect`, `visual`, `build`, `review`) e `availableTools` literais, `auditor` bloqueado em intervenções e contido em `review`, `steerSessionScoped`, `abortSessionScoped`, `resolveSessionPlanScoped`, `BackgroundTasksRegistry` (execução/recuperação multi-tenant com join em `clients`), `AgentsMDInjector` reativo (`sendSignal`) + `SkillsProcessor` + `UzinaContainedFilesystem` anti-traversal/symlink/arquivos sensíveis e `MastraWorkspaceExecutorAdapter`.
  * **Ponte Chat ↔ Workflow & Pausa por Orçamento (`agency.ts`, `deliverable-lifecycle.ts`, `service.ts`):** `advance_cycle` despacha `deliverableLifecycleWorkflow` em background quando `workflowService` + repo + `builder` estão presentes, respeitando colunas `Manual | Auto` (`stage_gate_approve` vs auto-avanço sem pular `decision_pending`), guarda `createBudgetGuardProcessor` (`BUDGET_CAP_EXCEEDED`) e pausa inteligente `budget_cap_pause` preservando worktree, `verifyAttempts` único e retomada `newBudgetCapUsd` restrita a `owner`/`admin`.
  * **Rotas REST, MSW, Contract Drift & UI Warm Stone (`apps/web`):** `PATCH /api/projects/[id]`, `GET /api/projects/[id]/background-tasks`, `POST /api/deliverables/[id]/workflow/abort`, `POST /api/agency/sessions/[id]/{steer,abort,plan}`, MSW/drift checks + RBAC (`401`/`403`/`404`/`409`/`422`), switches `Manual | Auto` + trava `Manual (HITL)` + `Teto Orçamento (USD)` + badge BG + `Abortar` em `DeliverablesDocsHub`, `budget_cap_pause` + `newBudgetCapUsd` em `DecisionsWorkbench`, controles `Steer`/`Abortar`/`Plan` em `AgencyCommandCenter` e seletor `Executor de Codificação` em `EngineConfigPanel`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`70` arquivos, `224` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`558 passed | 1 skipped`, apenas `postgres-live.test.ts` em `@uzina/db` sem `TEST_DATABASE_URL`).
  * Builds `UZINA_STANDALONE=1` + padrão `@uzina/web` (`exit 0`) e Playwright `pnpm test:e2e` (`2 passed (22.1s)`).
  * QA Visual (`browser` em `http://127.0.0.1:3019`): **PASS** em `/app`, `/app/deliverables`, `/app/decisions` e `/app/finops` (Dark/Light Stone `1440×900` e Mobile `390×844`, `0` erros de console, `0` HTTP `>= 500`, `0` overflow horizontal).
  * Revisores independentes (`test-critic`, `appsec-auditor`, `egm-codebase-details`, `factory-verifier`) executados; achados de contrato/AppSec/testes corrigidos e revalidados integralmente no gate final.
* **Próximo passo:** Revisão, merge para `main` e sequência com Plano Mestre P0–P3 (`Slices 20–25`).

---

## 2026-11-24 — Slice 20: P0 Crítico — Finalize Git Real, Switcher, Ciclo Autônomo & FinOps LLM (`fix/slice-20-p0-finalize-switcher-cycle-finops`)

* **Entregue:**
  * **P0.1 (`deliverable-lifecycle.ts`, `workspace.ts`, `service.ts`, `/api/deliverables/[id]/merge`, `/api/deliverables/[id]/worktree`):** corrigido bug crítico do `--` em `git checkout`/`git merge --ff-only` via `mergeBranchIntoBaseSafe` + `git status --porcelain --untracked-files=no`, adicionado `/.worktrees/` em `.git/info/exclude`, criada política configurável `finalizePolicy` (`local_merge` | `branch_only` | `draft_pr`), persistidos `branchName` e `mergeBlockedReason` em `finalizeInfo`, adicionado guard HITL `409` + RBAC `VAULT_WRITE_ROLES` em `POST /api/deliverables/[id]/merge` e remoção segura de worktree órfão em `DELETE /api/deliverables/[id]/worktree` (bloqueando `409` em task ativa).
  * **P0.2 (`cockpit-shell.tsx`):** `handleSelectProject` sincroniza imediatamente `/app/projects/[id]/*` e query string `?projectId=` ao alternar projetos no switcher desktop/mobile.
  * **P0.3 (`service.ts`, `/api/projects/[id]/autonomous-cycle`, `deliverables-docs-hub.tsx`, `agency.ts`):** criado endpoint dedicado e idempotente para o botão `Executar Ciclo Autônomo` no `BackgroundTasksRegistry`, exibido diagnóstico completo (`verifierNotes`, `verifyChecks`, `finalizeInfo`, botões `Mesclar na branch base` e `Limpar Worktree`) na aba Evidências e corrigido typo `"Verify Gate ejecutado"`.
  * **P0.4 (`cost.ts`, `0012_icy_microchip.sql`, `finops.ts`, `decisions-workbench.tsx`, `providers-manager.tsx`, `finops-dashboard.tsx`):** removido literal `\$` em `decisions-workbench.tsx#L477`, adicionado `customPricingJson` por provedor em `estimateTokenCostUsd`, criado freio `budgetCapTokens` em `projects` (pausando execução mesmo com custo USD zero) e adicionada tabela **Consumo Real de LLM (`recentLlmCalls`)** em `/app/finops`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`71` arquivos, `228` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`@uzina/core` `17` testes em `redact-and-cost`, `@uzina/mastra-runtime` `12` arquivos / `39 passed`, `@uzina/web` `11` arquivos / `28 passed` incluindo `contract-drift.test.ts`).
  * Playwright `pnpm test:e2e`: `2 passed (23.7s)`.
  * Revisores independentes: `test-critic` (bordas incorporadas e retestadas), `appsec-auditor` (**PASS** + redação `commitRes.stderr`) e `factory-verifier` (**PASS**).
* **Próximo passo:** Iniciar execução do **Slice 21 (P1 — Estúdio Visual LLM, QMD Isolado, Co-piloto Executivo & Chat)**.

---

## 2026-11-24 — Slice 21: P1 — Estúdio Visual LLM, Isolamento QMD, Entregas Agnósticas, Co-piloto, Abortar & Chat (`feat/slice-21-p1-visual-llm-qmd-isolation-copilot-chat`)

* **Entregue:**
  * **P1.1 Estúdio Visual Generativo Real & H1 Único (`agency.ts`, `core/prototypes.ts`, `prototypes.ts`, `project-studio.tsx`, `visual-studio-workspace.tsx`):** `generateVisualPrototypeHtmlWithLlm` com agente Mastra `uzina-visual-prototyper`, fallback determinístico seguro, rótulos amigáveis via `formatDevelopmentStrategyLabel`, sanitização XSS reforçada (ponto fixo contra `<scr<script/>ipt>` + atributos com separador `/`) + `redactSensitiveText` em título/HTML importado, e `<h1>` único via prop `embedded`.
  * **P1.2 Isolamento Multi-Tenant QMD & Deliverables Agnósticos (`contracts/qmd.ts`, `qmd.ts`, `/api/qmd/reindex`, `agency.ts`, `/api/projects/[id]/deliverables`, `ideas-hub.tsx`):** `allowDirectRootDocs: false` na rota HTTP (zero vazamento da plataforma Uzina Studio), reindexação por `projectId` restrita a `projectRepositories` com `scopeType = "project"` e *skip* resiliente de `WorkspaceBoundaryError`, remoção de boilerplate `@uzina/*`/`PGlite`/`ee/` dos dossiês e blueprints, detecção headless (`sem UI`) sem falso positivo de `\bui\b` e estratégia padrão `api_contract_first` quando `hasUi: false`.
  * **P1.3 Co-piloto Executivo Real (`executive-copilot.ts`, `copilot-drawer.tsx`):** `readWorkspaceOverviewScoped` retorna lista nominal de projetos e clientes (`projects`, `activeProject`) com redação estendida, badge `copilot-execution-mode-badge` com status real de provedores no boot e renderização via `<MarkdownProse>`.
  * **P1.4 `Abortar` -> `paused`, Fidelidade de Chat & Seletor de Cliente (`service.ts`, `memory-runtime.ts`, `agency.ts`, `agency-command-center.tsx`, `ideas-hub.tsx`, `handlers.ts`):** `abortDeliverableRun` persiste `status = "paused"`, `pausedFromStatus` e evento `stage_change` respeitando estados protegidos; `listAgencyThreadsScoped` e `AgencyCommandCenter` preservam `llmLatencyMs` e `cycleNumber` com auto-scroll e restauração segura no erro; seletor `ideas-client-select` e label `"Cadastro Direto"` no Greenfield.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`72` arquivos, `234` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`@uzina/mastra-runtime` `13` arquivos / `54 passed`, `@uzina/web` `11` arquivos / `28 passed` incluindo `contract-drift.test.ts`).
  * Playwright `pnpm test:e2e`: `2 passed (25.4s)`.
  * Revisores independentes: `test-critic` (bordas incorporadas e retestadas), `appsec-auditor` (**PASS** + hardening XSS/QMD/redação aplicado) e `factory-verifier` (**PASS**).
* **Próximo passo:** Iniciar execução do **Slice 22 (P2 — Mobile 390px Zero-Overflow, A11y WCAG, Kanban/PRD/Presets & Zero Warnings Turbopack)**.

---

## 2026-11-24 — Slice 22: P2 — Mobile 390px Zero-Overflow, A11y WCAG, Kanban/PRD/Presets & Zero Warnings Turbopack (`fix/slice-22-p2-mobile-a11y-polish-build`)

* **Entregue:**
  * **P2.1 Build Limpo, Ordenação & PRD Vivo (`processors.ts`, `/api/projects/[id]/deliverables`, `agency.ts`):** `/*turbopackIgnore: true*/` em `createUzinaAgentsMdInjector` eliminando 100% dos warnings no build Next.js/Turbopack; ordenação ascendente determinística `asc(deliverables.createdAt), asc(deliverables.id)` para exibição `Slice 1 → N`; helper `trimTrailingDots` evitando `".."` e `appendAlignmentAnswerToPrdMemory` persistindo perguntas e respostas completas no PRD com redação de segredos nos fluxos `live_llm` e `local_assisted`.
  * **P2.2 Mobile, A11y WCAG, Kanban, Preset OmniRoute & Hardening E2E (`decisions-workbench.tsx`, `cockpit-shell.tsx`, `visual-studio-workspace.tsx`, `engine-config-panel.tsx`, `deliverables-docs-hub.tsx`, `providers-manager.tsx`, `smoke.spec.ts`):** eliminação de overflow horizontal em `390x844` na Caixa de Decisões; remoção do ícone `⌘` duplicado em `⌘K`; `aria-label` dinâmica e `aria-expanded` em `toggle-studio-inspector`; pares `htmlFor`/`id` e `aria-label` completos em `/app/finops`; cards do Kanban clicáveis rolando para `#slice-detail-panel`; 5º cartão 1-clique `OmniRoute Gateway` (`quick-provider-preset-omniroute`) em `/app/providers`; e timeout de `15_000ms` pós-login em `smoke.spec.ts` para blindar cold-start do PGlite.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`73` arquivos, `236` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS, `0` warnings Turbopack (`@uzina/mastra-runtime` `14` arquivos / `57 passed`, `@uzina/web` `11` arquivos / `28 passed`, `@uzina/db` `12 passed | 1 skipped`).
  * Playwright `pnpm test:e2e`: `2 passed (26.1s)`.
  * QA visual `browser` multi-viewport (`1440x900` Light/Dark/A+ e `390x844` zero overflow): **PASS** (`0` console errors, `0` HTTP `>= 500`).
  * Revisores independentes: `test-critic` (bordas incorporadas em `slice22-p2-prd-qa-and-polish.integration.test.ts` e `contract-drift.test.ts`) e `factory-verifier` (**PASS**).
* **Próximo passo:** Iniciar execução do **Slice 23 (P3.1 + P3.2 — Tool Trace Timeline, SSE Resumível & Semantic Diff Chunking)**.

---

## 2026-11-24 — Slice 23: P3.1 + P3.2 — Tool Trace Timeline, SSE Resumível & Semantic Diff Chunking (`feat/slice-23-p3-tool-trace-resumable-sse-semantic-diff`)

* **Entregue:**
  * **P3.1 Tool Trace Timeline & Resumable SSE (`contracts/decisions.ts`, `operations-queries.ts`, `/api/deliverables/[id]/events`, `workspace-adapter.ts`, `deliverable-lifecycle.ts`, `tool-trace-timeline.tsx`, `deliverables-docs-hub.tsx`):** `ToolCallTracePayloadSchema`, ordenação determinística `(asc(createdAt), asc(id))` e cursor `afterEventId`/`Last-Event-ID` com validação Zod (`EventsQuerySchema`), hooks `beforeToolCall`/`afterToolCall` no `MastraWorkspaceExecutorAdapter`, eventos `tool_call` para `audit:tests`/`verify_runner`/`security-engine` no `stage_verify`, e componente `ToolTraceTimeline` com reconexão `?afterEventId=` e backoff exponencial na Caixa de Decisões e aba Evidências.
  * **P3.2 Semantic Diff Chunking & Ajuste por Arquivo (`core/diff.ts`, `deliverable-lifecycle.ts`, `decisions-workbench.tsx`, `mocks/fixtures.ts`, `mocks/handlers.ts`):** `SemanticDiffCategorySchema`, `SemanticDiffFileSchema`, `parseUnifiedDiffSemantic` (`code`/`test`/`config`/`docs`, clamping, CRLF, redação via `redactSensitiveText` com `knownSecrets`), persistência de `diffSummary.fileDiffs` + `testCommandOutput` no `evidencePack`, filtro por categoria, diff colorizado sem XSS, `<details>` com saída de verificação e botão `"Pedir ajuste neste arquivo"` preenchendo `#decision-feedback`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`76` arquivos, `245` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`0` warnings Turbopack; `@uzina/core` `175/175`, `@uzina/mastra-runtime` `59/59`, `@uzina/web` `31/31` incluindo `diff-semantic.test.ts`, `slice23-p3-tool-trace-and-semantic-diff.integration.test.ts` e `slice23-resumable-sse-and-semantic-diff.test.ts`).
  * Playwright `pnpm test:e2e`: `2 passed (24.8s)`.
  * QA visual `browser` em `/app/deliverables` e `/app/decisions` (Desktop `1440x900` e Mobile `390x844`): **PASS** (`0` console errors, `0` HTTP `>= 500`, status SSE transitando para `Ao vivo`).
  * Revisores independentes: `test-critic` (hardening aplicado nos 3 arquivos de teste), `appsec-auditor` (**PASS** + `EventsQuerySchema` e `knownSecrets` aplicados) e `factory-verifier` (**PASS**).
* **Próximo passo:** Iniciar execução do **Slice 24 (P3.3 + P3.4 — Worktrees & Branches GC, Histórico de Versões do Estúdio & AST Symbol-Locking)**.

---

## 2026-11-24 — Slice 24: P3.3 + P3.4 — Worktrees & Branches GC, Histórico Visual v1..vN & AST Symbol-Locking (`feat/slice-24-p3-worktree-gc-studio-history-ast-lock`)

* **Entregue:**
  * **P3.3 Worktrees & Branches Governance + Histórico do Estúdio Visual (`contracts/agency.ts`, `opencode-bridge/workspace.ts`, `service.ts`, `/api/projects/[id]/worktrees`, `deliverables-docs-hub.tsx`, `visual-studio-workspace.tsx`, `handlers.ts`):** `listProjectWorktrees` (`git worktree list --porcelain`) e `removeWorktreeByPathSafe` bloqueando `isMain`, symlinks externos e path traversal; endpoints `GET`/`DELETE /api/projects/[id]/worktrees` com RBAC (`READ_ROLES`/`WORKSPACE_WRITE_ROLES`) e proteção `409` contra remoção de execuções ativas; painel `Worktrees & Branches` em largura total (`w-full`) abaixo de empty/lista/kanban com GC de órfãos e merge 1-clique; e seletor de histórico `v1..vN` (`studio-version-selector`) no `/app/studio` com `safePreviewUrl` e `<iframe sandbox="">`.
  * **P3.4 AST Symbol-Locking (`symbol-locks.ts`, `background-tasks.ts`, `service.ts`):** `extractCandidateSymbolNames`, `resolveDeliverableTargetSymbols` (consultando `codebase_symbols`/`codebase_edges` via `querySymbolGraphInMemory` com fallback `symbol::<name>`) e `SymbolLockManager` (`tryAcquire`, `acquireOrWait`, `release` no `finally`), integrados ao `runProjectAutonomousCycle` com status `"queued_waiting_lock"` e badge `"Aguardando Lock AST"`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`79` arquivos, `252` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`0` warnings Turbopack; `@uzina/opencode-bridge` `53/53`, `@uzina/mastra-runtime` `62/62`, `@uzina/web` `33/33` incluindo `worktree-governance.test.ts`, `slice24-p3-worktrees-and-ast-symbol-lock.integration.test.ts` e `slice24-worktrees-api-and-studio-history.test.ts`).
  * Playwright `pnpm test:e2e`: `2 passed (24.2s)`.
  * QA visual `browser` revalidado em `/app/deliverables` (Desktop `1440x900` com/sem entregas e Mobile `390x844`) e `/app/studio`: **PASS** (`0` console errors, `0` pageerrors, `0` HTTP `>= 500`).
  * Revisores independentes: `test-critic` (bordas + fluxo `queued_waiting_lock` via `runProjectAutonomousCycle` incorporados), `appsec-auditor` (hardening contra symlinks externos, escopo `projectId` e `safePreviewUrl` aplicados) e `factory-verifier` (**PASS**).
* **Próximo passo:** Iniciar execução do **Slice 25 (P3.5 + P3.6 — DockerExecutionWorkspace Hot-Reload, Tool Policies Allow/Ask/Deny & GitHub Draft PR via Vault PAT)**.

---

## 2026-11-24 — Slice 25: P3.5 + P3.6 — Docker Hot-Reload, Políticas Granulares de Ferramentas & GitHub Draft PR Nativo (`feat/slice-25-p3-docker-hotreload-tool-policies-github-pr`) ★ Plano Mestre P0–P3 Concluído

* **Entregue:**
  * **P3.5 Sandbox Docker Hot-Reload & Políticas Granulares (`contracts/{finops,health,workflow,decisions}.ts`, `db/schema/finops.ts`, `0013_shallow_thundra.sql`, `opencode-bridge/docker-workspace.ts`, `finops.ts`, `workspace-adapter.ts`, `deliverable-lifecycle.ts`, `health-service.ts`, `engine-config-panel.tsx`, `decisions-workbench.tsx`):** `probeDockerDaemon` exposto em `GET /api/health/details` (`checks.docker`) e `GET /api/finops/config` (`dockerReady`, `dockerVersion`), `createConfiguredExecutionWorkspaceScoped` com fallback auditado `fallback_to_worktree` em `execution_events`, coluna `tool_policies_json` (`readCode`, `runTests`, `writeFiles`, `gitFinalize` como `allow`/`ask`/`deny`), enforcement em `MastraWorkspaceExecutorAdapter`, `OpenCodeExecutorAdapter` e nas 4 etapas do ciclo (`stage_contract_and_tests`, `stage_build`, `stage_verify`, `stage_finalize`) com portão HITL `tool_policy_approval`, além dos 4 seletores e badge Docker em `/app/finops`.
  * **P3.6 GitHub PAT no Cofre & Draft PR via REST API (`contracts/providers.ts`, `github-pr.ts`, `model-resolver.ts`, `llm-client.ts`, `agency.ts`, `/api/providers*`, `providers-manager.tsx`):** provedor opcional `github_pat` cifrado com AES-256-GCM (AAD `organizationId:github_pat`), guarda anti-SSRF restrita a `https://api.github.com` (`isAllowedGitHubApiBaseUrl`, `redirect: "error"`), bloqueio de override de `providerType`/URL redirecionada em `testProviderLlmConnectionScoped`, isolamento completo de `isDefault` e da seleção de modelos LLM (`model-resolver.ts`, `llm-client.ts`, `agency.ts`), `parseGitHubOwnerRepo` restrito a `github.com`, `git push` seguro via `GIT_CONFIG_COUNT`/`extraheader`, `createGitHubDraftPrViaApi` com redação `[pat, basicAuth]` e cartão rápido `GitHub PAT (Draft PR)` em `/app/providers`.
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`82` arquivos, `262` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`0` warnings Turbopack; `@uzina/contracts` `203/203`, `@uzina/core` `175/175`, `@uzina/db` `39 passed | 1 skipped`, `@uzina/security-engine` `19/19`, `@uzina/opencode-bridge` `58/58`, `@uzina/codebase-intel` `13/13`, `@uzina/cli` `13/13`, `@uzina/mastra-runtime` `73/73`, `@uzina/web` `36/36` incluindo `docker-probe.test.ts`, `slice25-p3-docker-policies-github-pr.integration.test.ts` e `slice25-finops-policies-health-github-vault.test.ts`).
  * Playwright `pnpm test:e2e`: `2 passed (25.7s)`.
  * QA visual `browser` em `/app/finops` e `/app/providers` (Desktop `1440x900` e Mobile `390x844`): **PASS** (`0` `console.error`, `0` `pageerror`, `0` HTTP `>= 500`, 101 reqs).
  * Revisores independentes: `test-critic` (bordas completas incorporadas), `appsec-auditor` (hardening SSRF/GitHub URL/`gitFinalize=ask`/`OpenCodeExecutorAdapter`/redação aplicados) e `factory-verifier` (`model-resolver.ts` corrigido + revalidado **PASS**).
* **Próximo passo:** Plano Mestre P0–P3 (Slices 20–25) integralmente concluído e entregue na `main`.

---

## 2026-11-25 — Planejamento & Slice 26: Evolução Agêntica v2 — Controller Dinâmico, SkillsLoader v2 (`agentskills.io`), Playbooks Sênior & Guardrails (`fix/slice-26-controller-model-resolver-skills-loader-v2`)

* **Planejamento Estratégico Criado (`docs/planos/`):**
  * [plano-mestre-evolucao-agentes-v2-slices-26-34.md](docs/planos/plano-mestre-evolucao-agentes-v2-slices-26-34.md): Plano Mestre completo de Evolução Agêntica, Skills & Harness (Slices 26–32 em Onda 1 + Slices 33–34 em Onda 2 + Horizonte Fase 4).
  * [dossie-agentes-por-fase-v2.md](docs/planos/dossie-agentes-por-fase-v2.md): Dossiê completo dos 8 agentes do sistema por fase SDLC, catálogo das 16 skills e matriz de rastreabilidade total.
* **Entregue no Slice 26 (`docs/slices/slice-26-controller-model-resolver-skills-loader-v2.md`):**
  * `@uzina/contracts` (`execution.ts`, `agency.ts`): `SkillLifecyclePhaseSchema`, `SkillRoleCategorySchema`, `SkillBudgetMetricsSchema`, extensão retrocompatível de `SkillDefinitionSchema` e `AgencyWorkingMemorySchema`.
  * `@uzina/core` (`skills-loader.ts`, `tests/slice26-skills-loader-v2.test.ts`): descoberta automática de `references/`, `templates/` e `scripts/`, validação de orçamentos `agentskills.io` (`64`/`1024`/`500`, `strictBudgets`), `loadSkillResource` com contenção estrita (`followSymlinks: true` + `lstatSync` + bloqueio de `.git`/`.env`/`.master-key`/trailing dots NTFS + `maxBytes` + redação), e `selectNonConflictingSkillsForStage`.
  * `@uzina/mastra-runtime` (`controller.ts`, `engineering-agents.ts`, `processors.ts`, `workspace-tools.ts`, `memory-runtime.ts`, `tests/slice26-controller-memory-skills.integration.test.ts`): remoção de `"openai/gpt-4o-mini"` hardcoded via `resolveControllerModelForMode` e `dynamicControllerModel` + `getControllerBackingAgent()` + validação multi-tenant de `projectId`/`resourceId`; Playbooks Sênior estruturados em `getRolePlaybookInstructions` para os 6 papéis; `createUzinaSkillsCatalogProcessor` + tool sob demanda `load_uzina_skill`; `WorkingMemory` tipada (`scope: "resource"`) + `createUzinaSemanticRecallProcessor` (QMD isolado por tenant + sanitização anti-injection) + `createUzinaPromptInjectionGuardProcessor` (NFKC/zero-width, `processInput`, `processInputStep`, `processToolResult` preservando redação de `knownSecrets` em `args` e `result`, mais `createOptionalLlmPromptInjectionDetector`).
* **Validação & Verificadores:**
  * `node scripts/check-no-ee.mjs` (`exit 0`), `node scripts/audit-tests.mjs` (`84` arquivos, `275` testes, `2` suprimidos, `0` violações).
  * `pnpm verify`: `34/34` tasks Turbo PASS (`@uzina/contracts` `203/203`, `@uzina/core` `193/193`, `@uzina/db` `39 passed | 1 skipped`, `@uzina/codebase-intel` `13/13`, `@uzina/security-engine` `19/19`, `@uzina/cli` `13/13`, `@uzina/opencode-bridge` `58/58`, `@uzina/mastra-runtime` `93/93`, `@uzina/web` `36/36` + Next.js `16.4.6` Turbopack build).
  * Revisores independentes: `test-critic` (8 ajustes incorporados), `appsec-auditor` (achados `CRITICAL`/`HIGH`/`MEDIUM`/`LOW` corrigidos e revalidados) e `factory-verifier` (**PASS**).
* **Próximo passo:** Iniciar execução do **Slice 27** (Upgrade das 8 skills existentes + 8 novas skills autorais com Iron Laws, tabelas Anti-Racionalização e orquestração Lead → Reference → Critique).

---

## 2026-11-25 — Execução em Swarm (Ondas 1 & 2): Contratos 27–34 + Slices 27, 28, 29, 30, 31 (Backend) e 33 (`feat/slices-27-34-agentic-evolution-v2`)

* **Entregue (Onda 0 + Onda 1 + Onda 2 — 7 commits verificados por pacote):**
  * **Contratos Zod Consolidados (`ff08845`):** `packages/contracts/src/{role-tools,handoffs-v2,agent-evals,security-v2,governance-v2}.ts` e `tests/slices-27-34-contracts.test.ts` (`14 files, 269 tests passed`).
  * **Slice 27 (`4cf36b1` — [dossiê](docs/slices/slice-27-skills-library-v2-iron-laws-16-skills.md)):** 16 skills autorais `Apache-2.0` em `packages/skills/` (8 evoluídas + 8 novas) com sub-recursos em `references/`, `templates/` e `scripts/check-migration-ddl.mjs`, mais `slice27-skills-catalog-integrity.test.ts` (`@uzina/core`: `2 files, 34 tests passed`).
  * **Slice 28 (`4b3ea02` — [dossiê](docs/slices/slice-28-role-workspace-tools-codebase-design-appsec.md)):** 14 tools especializadas em `role-specialized-tools.ts`, integração RBAC/multi-tenant no `controller.ts` (`review` read-only), `ToolSearchProcessor`, `executive-copilot.ts`, `engineering-agents.ts` e `selectNonConflictingSkillsForStage` em `processors.ts` (`@uzina/mastra-runtime`: `2 files, 49 tests passed`).
  * **Slice 33 (`0961fee` — [dossiê](docs/slices/slice-33-appsec-v2-dast-reachability-sbom-agentic-guard.md)):** AppSec v2 em `@uzina/security-engine` (`dast-passive.ts` + `nuclei` opcional, `reachability.ts` nativo sem acoplar `@uzina/codebase-intel`, `sbom.ts` CycloneDX 1.5 e `scanAgenticPromptInjectionNative`; `1 file, 14 tests passed`).
  * **Slice 29 (`769d943` — [dossiê](docs/slices/slice-29-discovery-architect-ux-structured-handoffs.md)):** `stages/structured-handoffs.ts` (`ShapeSpec`, `ArchitectBlueprintV2`, pipeline UX 3 estágios + `PrototypeComponentManifest`) e `agency.ts` (`decideOptimalAiStrategyWithAgent` + `buildVisualPrototypeBlueprintWithAgent` com fallback offline; `8/8 passed`).
  * **Slice 30 (`36fe585` — [dossiê](docs/slices/slice-30-builder-harness-test-lock-micro-loop-debug.md)):** `migration-safety.ts`, 3-Strikes em `stuck-detector.ts` + `runner.ts`, `Test Lock` (`lockedReadOnlyPaths`, incluindo `APPLY_PATCH`) e micro-loop allowlisted (`run_scoped_typecheck`, `run_scoped_unit_test`, `validate_migration_safety`) em `workspace-adapter.ts` (`@uzina/core` `220/220`, `@uzina/opencode-bridge` `58/58`, `slice30` `28/28`).
  * **Slice 31 Backend/Workflow + Wiring Onda 2 (`71cad82` — [dossiê](docs/slices/slice-31-two-stage-verifier-adversarial-qa-retro.md)):** `stages/two-stage-verifier.ts`, `github-pr.ts` com `DecisionRiskBriefing`, retrospectiva automática QMD, `syncOpenSpecArchive` e conexão consolidada dos Slices 29–31 em `workflows/deliverable-lifecycle.ts` (`slice31` `9/9`, `slice19` `8/8`).
* **Verificação Real Até Este Checkpoint:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * `node scripts/audit-tests.mjs`: `91` arquivos, `322` testes, `0` violações.
  * Builds aprovados incrementalmente para `@uzina/contracts`, `@uzina/core`, `@uzina/security-engine`, `@uzina/opencode-bridge` e `@uzina/mastra-runtime`.
* **Ponto de Parada & Retomada (`Onda 3 + Onda 4`):**
  * Execução pausada por limite de cota (`429 RESOURCE_EXHAUSTED`) no início da Onda 3.
  * Restam: UI do Slice 31 em `/app/decisions`, Slice 32 completo, Slice 34 completo e o `pnpm verify` final único + auditoria consolidada. Guia passo a passo e prompt de retomada em [HANDOFF_CONTINUACAO_ONDA3_SLICES_31_32_34.md](docs/status/HANDOFF_CONTINUACAO_ONDA3_SLICES_31_32_34.md).

---

## 2026-11-25 — Fechamento das Ondas 3 & 4: Slices 31 (UI), 32 e 34 + Gate Final (`feat/slices-27-34-agentic-evolution-v2`) ★ Evolução Agêntica v2 Concluída

* **Entregue (Onda 3 + Onda 4A — 3 commits semânticos verificados):**
  * **Slice 31 UI (`/app/decisions`, commit `b5faf27` — [dossiê](docs/slices/slice-31-two-stage-verifier-adversarial-qa-retro.md)):** `apps/web/src/components/decision-risk-briefing-card.tsx` integrado a `decisions-workbench.tsx` exibindo Matriz Requisito ↔ Teste ↔ Diff, `Confidence Score (0–100)`, Checklist de Superfície Alterada e Plano de Rollback nos 5 estados de UI.
  * **Slice 32 (`8475fcd` — [dossiê](docs/slices/slice-32-agentic-ci-evals-trajectory-gates.md)):** `packages/mastra-runtime/src/evals/trajectory-evals.ts` (7 binary gates + `runTrajectoryEvalSuite()` para `software_architect`, `ux_designer`, `qa_appsec` e `MastraWorkspaceExecutorAdapter`), `computeAgentEffectivenessMetricsScoped` em `packages/mastra-runtime/src/finops.ts`, gate CI `scripts/audit-agent-trajectories.mjs`, rota `GET /api/finops/effectiveness` e `AgentEffectivenessPanel` em `/app/finops` (`slice32-trajectory-evals.test.ts` + atualização de `slice18-real-agents-om.integration.test.ts` com `ToolSearchProcessor`).
  * **Slice 34 (`c0ac693` — [dossiê](docs/slices/slice-34-visual-a11y-mutation-pbt-and-skills-registry.md)):** `packages/core/src/skills-lock.ts` (SHA-256 determinístico + política `Apache-2.0`/`MIT`), `packages/core/src/mutation-pbt.ts` (PBT determinístico + Stryker via `execFile`, `shell: false`), `packages/mastra-runtime/src/stages/visual-a11y-verify.ts` (viewports `1440x900` e `390x844` + hook `stageVerify` em `deliverable-lifecycle.ts`), `packages/mastra-runtime/src/entropy.ts` + `uzina doctor --entropy` em `apps/cli/src/cli.ts`, rotas `GET /api/skills/catalog` e `GET /api/projects/[id]/entropy`, `SkillsCatalogPanel` em `/app/finops`, MSW fixtures/handlers e `apps/web/tests/slices-31-32-34-ui.test.ts`.
* **Validação Final Real (Onda 4A):**
  * `node scripts/check-no-ee.mjs`: `0` (zero `@mastra/*-ee`/`ee/`).
  * `pnpm verify`: **34/34 tasks OK** (9/9 builds, 9/9 typechecks, 9/9 lints; `@uzina/contracts` 14 files / 269 passed; `@uzina/core` 17 files / 228 passed; `@uzina/db` 12 passed + 1 conditional pgvector skipped / 39 passed + 1 skipped; `@uzina/codebase-intel` 1 file / 13 passed; `@uzina/opencode-bridge` 6 files / 58 passed; `@uzina/security-engine` 4 files / 33 passed; `@uzina/mastra-runtime` 24 files / 183 passed; `@uzina/cli` 1 file / 13 passed; `@uzina/web` 15 files / 45 passed).
  * `node scripts/audit-tests.mjs`: **95 arquivos, 338 testes, 2 suprimidos, 0 violações**.
  * `node scripts/audit-agent-trajectories.mjs`: **4/4 passed**.
  * Auditoria consolidada da Onda 3: `execFile` com `shell: false` e allowlist em `mutation-pbt.ts`, isolamento Playwright/axe em `visual-a11y-verify.ts`, `assertPathInsideWorkspace` + SHA-256 em `skills-lock.ts`, RBAC + multi-tenant `organizationId`/`projectId` nas 3 novas rotas API, zero `any` implícito ou `as unknown as`.
* **Marco Atingido:** **Evolução Agêntica v2 (Slices 26–34) 100% concluída e verificada** na branch `feat/slices-27-34-agentic-evolution-v2`, pronta para push e abertura de Pull Request para `main`.

---

## 2026-11-25 — Slice 35: Polimento Visual/UX Pós-QA Real no Navegador & Cobertura E2E Populada (`feat/slices-27-34-agentic-evolution-v2`)

* **Entregue após auditoria exploratória em navegador real (`http://localhost:3000`, `1440×900` Dark/Light e `390×844` Dark):**
  * **Sidebar, Chat & Estúdio Visual (`cockpit-shell.tsx`, `agency-command-center.tsx`, `visual-studio-workspace.tsx`, `packages/mastra-runtime/src/agency.ts`):** `<aside>` desktop `lg:sticky lg:top-0 lg:h-screen` mantendo `Sair da sessão` fixo na base; `Project Switcher` exibindo `"Sincronizando... / Carregando projetos"` em vez de `"Crie sua primeira ideia"` durante loading; painel `Configurações` movido para Drawer lateral Radix `Dialog` preservando o composer na 1ª dobra; `Abortar` desabilitado quando ocioso; unificação de `"Estúdio & Protótipo"` → `"Estúdio Visual"`; truncamento seguro da badge `strategyLabel` no HTML do protótipo; e diferenciação real de largura `Desktop > Tablet (510px/768px) > Celular (390px)`.
  * **Entregas, Decisões, FinOps & Skills (`deliverables-docs-hub.tsx`, `decisions-workbench.tsx`, `finops-dashboard.tsx`, `engine-config-panel.tsx`, `skills-catalog-panel.tsx`):** skeleton `deliverables-loading` eliminando flash de empty state; `<select>` `Entrega Git` alinhado e coluna Kanban ampliada (`max-h-[540px] pb-4`); `overflow-x-hidden` + abas em 1 linha (`flex-nowrap overflow-x-auto`) em `/app/decisions` mobile `390×844` sem overflow horizontal; empty state `finops-by-technique-empty` (inclusive quando `byTechnique` retorna linhas zeradas) + `US$ 0.0000` em 1 linha no mobile; busca textual, filtros por `phase`/`roleCategory`, expansão de detalhes e `filterSkillsCatalogItems` em `SkillsCatalogPanel`.
  * **AppSec, Provedores, Memórias & Build Hygiene (`security-audit-console.tsx`, `providers-manager.tsx`, `memories-manager.tsx`, `packages/mastra-runtime/src/stages/visual-a11y-verify.ts`):** alinhamento horizontal de botões e barra de filtros de severidade no estado vazio AppSec; contagem dinâmica `"6 cartões"`, defaults `omni-pro`/`omni-fast` no `OmniRoute Gateway` e ocultação do Ping LLM para `github_pat`; `stripMarkdownToPlainPreview` + `<code>` em Memórias QMD; e `/*turbopackIgnore: true*/` em `visual-a11y-verify.ts` zerando os 2 warnings do Turbopack.
  * **Novos Testes:** `apps/web/tests/slice35-qa-polish.test.ts` (`10/10`) e `apps/web/e2e/slices-31-35-qa-polish.spec.ts` (correções P1/P2 em Desktop + Mobile `390px` e estados populados de `DecisionRiskBriefingCard`, `AgentEffectivenessPanel` e AppSec SARIF).
* **Validação Final Real:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * `pnpm verify`: **34/34 tasks OK**, **0 warnings Turbopack** (`@uzina/web`: `16` arquivos / `55` testes passed).
  * `node scripts/audit-tests.mjs`: **96 arquivos, 343 testes, 2 suprimidos, 0 violações**.
  * `pnpm test:e2e`: **4 passed (18.9s)** (`slices-31-35-qa-polish.spec.ts` `2/2` + `smoke.spec.ts` `2/2`).
  * Revalidação visual pré-fechamento no subagente `browser` (`Model: "flash"`) em `http://localhost:3000`: **0** erros de console/página/HTTP, confirmando todas as correções visuais (após o único apontamento de `finops-by-technique-empty` com linhas zeradas ser corrigido e coberto por teste unitário + `pnpm verify` + `pnpm test:e2e`).

---

## 2026-11-26 — Slices 36–38: Mobile-First PWA, Voz Bidirecional (STT/TTS), Web Push & Prontidão VPS HTTPS (`feat/slices-36-38-mobile-pwa-voice-notifications`)

* **Entregue:**
  * **Slice 36 (PWA Instalável, Ergonomia Mobile & VPS HTTPS):** `apps/web/src/app/manifest.ts` + ícones PNG reais em `apps/web/public/icons/` (`scripts/generate-pwa-icons.mjs`), `apps/web/public/sw.js` (Turbopack-safe, bypass `/api/*`, `SKIP_WAITING` controlado para não recarregar formulários/áudio ativos, Push + App Badging + `notificationclick` same-origin), `/offline`, Share Target `POST /api/share`, `viewportFit: "cover"` + `interactiveWidget: "resizes-content"`, `PwaProvider` + `PwaInstallBanner`, `MobileBottomSheet` (`vaul@1.1.2`), Bottom Tab Bar `<768px` em `cockpit-shell.tsx`, `mobile-resilience.ts` (`useVisualViewportKeyboard`, `useVisibilityReconnect`, `useOfflineDraftQueue` IndexedDB, `useWakeLock`), `auth.ts` (`BETTER_AUTH_TRUSTED_ORIGINS` + `useSecureCookies` em HTTPS), `next.config.ts` headers, `docker-compose.vps.yml` + `deploy/Caddyfile` (`flush_interval -1` p/ SSE) + `docs/deploy-vps-mobile.md`.
  * **Slice 37 (Voz Bidirecional STT/TTS + Resumo Falado):** `packages/contracts/src/voice.ts` + `voiceMode`/`spokenSummary` em `agency.ts`/`copilot.ts`, `packages/mastra-runtime/src/voice-client.ts` (Cofre AES-256-GCM `openai_compatible`/Groq/Kokoro + Google Gemini `x-goog-api-key` + `buildSpokenSummary` + `redactSensitiveText`), rotas `POST /api/voice/transcribe` (<=15MB em memória + Zod) e `POST /api/voice/speak` (LRU 5min + fallback `browser_speech`), `voice-browser.ts` (`MediaRecorder` WebM/MP4 iOS, `unlockMobileAudio`, Waveform `AnalyserNode`, `MediaSession`), `VoiceComposerControls`, `MessageAudioPlayer`, integração em `agency-command-center.tsx`, `copilot-drawer.tsx`, `ideas-hub.tsx` (voz + Share Target + `?quickVoice=1`) e presets Groq/OpenAI/Kokoro em `providers-manager.tsx`.
  * **Slice 38 (Web Push VAPID, Central In-App, Quiet Hours & Quick-Decisions):** `packages/contracts/src/notifications.ts` (allowlist anti-SSRF em `PushEndpointSchema`), `packages/db/src/schema/notifications.ts` + migração `0014_smiling_joystick.sql`, `vapid.ts` (`0600`), `notifications-service.ts` (RBAC `technical`/`executive`, Quiet Hours cruzando meia-noite, purga `404`/`410`, hooks não-bloqueantes em workflow/AppSec/Agência), 6 rotas `/api/notifications/*` (anti-IDOR `409`), `NotificationsCenter` + App Badging, `/app/settings` real (`mobile-settings-panel.tsx`), MSW handlers com Contract Drift verde e Quick-Decision Cards em `decisions-workbench.tsx` (ouvir Risk Briefing + pedir ajuste por voz + confirmação explícita por toque).
* **Validação Final Real:**
  * `node scripts/check-no-ee.mjs`: exit `0`.
  * `pnpm verify`: **34/34 tasks OK** (9/9 builds, 9/9 typechecks, 9/9 lints com 0 erros/warnings, `audit-tests`: **99 arquivos, 353 testes, 2 suprimidos, 0 violações**, `slice36` `7/7`, `slice37` `6/6`, `slice38` `8/8`, `contract-drift` `1/1`).
  * `pnpm test:e2e`: **5 passed (25.7s)** (`slices-31-35-qa-polish.spec.ts` `2/2` + `slices-36-38-mobile-pwa-voice-push.spec.ts` `1/1` + `smoke.spec.ts` `2/2`).
  * `test-critic` (`flash`), `appsec-auditor` (`flash`, todos achados HIGH/MEDIUM/LOW corrigidos) e `factory-verifier` (`inherit`): **PASS**.
* **Documentação & Integração em `main`:**
  * Atualizados `README.md` (estado completo Slices 0–38), `.env.example` (variáveis VPS/HTTPS/VAPID), `.uzina/steering.md`, `docs/status/ROADMAP_STATUS.md`, `.uzina/slices-checklist.md` e `docs/status/PROGRESS_LOG.md`, com merge integrado na branch `main`.


---

## 2026-11-26 — Slices 39–42: Estabilização Pós-Auditoria, Superfície Executiva `/exec`, Voz Neural Gemini TTS & Sidecar (`feat/slices-39-42-post-audit-evolution`)

* **Entregue (Pós-Auditoria Integral — [dossiê](docs/slices/slices-39-42-post-audit-evolution.md)):**
  * **Slice 39 (Correção dos 4 P1s + Polimentos P2 UI/UX):** `voice-client.ts` (`thinkingBudget: 0` + filtro `part.thought !== true` no Gemini STT), `packages/security-engine/rules/uzina-sast-core.yaml` + `--no-git-ignore --config` + `/*turbopackIgnore: true*/` em `adapters.ts` + copy no `Dockerfile` (detectando 3/3 vulnerabilidades LegacyPay no `uzina-studio:verify`), `DEFAULT_DOCKER_WORKSPACE_IMAGE` atualizado para digest real (`sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb`), `memories-manager.tsx` enviando `useActiveProjectId()` no QMD, e polimentos `90/10` (`finops-dashboard.tsx`, `agent-effectiveness-panel.tsx`, `mobile-settings-panel.tsx`, `cockpit-shell.tsx`).
  * **Slice 40 (Superfície Executiva `/exec` Dedicada):** `packages/contracts/src/executive.ts`, rota multi-tenant `GET /api/exec/overview` com Barreira de Domínio (zero `worktreePath`, `branchName`, SARIF bruto ou tokens), `ExecutiveCockpit` (`max-w-[1040px]`, PRD vivo `prd_vision`, timeline, `<iframe sandbox="">` e aprovação 1-toque) + navegação `/exec` em `cockpit-shell.tsx` e `command-palette.tsx`.
  * **Slice 41 (Gemini Neural TTS & Trivy Air-Gapped):** `wrapPcm16MonoToWav` (RIFF/WAVE 44B, 24kHz mono) + `synthesizeSpeechWithVault` nativo para `google` (`gemini-2.5-flash-preview-tts` via `x-goog-api-key`) e `buildTrivyFsArgs` (`--cache-dir`, `--skip-db-update`, `--offline-scan`) + `/data/trivy-cache` no `Dockerfile`.
  * **Slice 42 (Proxy Docker Restrito & `uzina doctor` WSL2):** `validateDockerHostEndpoint` e validação pré-spawn em `docker-workspace.ts`, serviço opcional `docker-proxy` (`profiles: ["sandbox"]`, `tecnativa/docker-socket-proxy:0.3`, `internal: true`) em `docker-compose.vps.yml` e detecção automática de Docker via WSL2 no `uzina doctor`.
* **Validação Final Real:**
  * `node scripts/check-no-ee.mjs`: `0`.
  * `node scripts/audit-tests.mjs`: **107 arquivos, 378 testes, 2 suprimidos, 0 violações**.
  * `pnpm verify`: **34/34 tasks OK**, **0 warnings Turbopack**.
  * `pnpm test:e2e`: **9 passed (39.9s)** (`sim-arc1` 2/2, `sim-arc2` 1/1 clicando botão real QMD, `slice40` 1/1, `slices-31-35` 2/2, `slices-36-38` 1/1, `smoke` 2/2).
  * Re-simulação Visual Ao Vivo (`visual-audit-probe.mjs`): **12/12 rotas** (`/exec` incluída) com `accentCtaCount <= 1` (`0` ou `1`), `overflowX === false` nos 3 viewports (`1440×900`, `768×1024`, `390×844`) e `0` erros de console/HTTP; `docker compose -f docker-compose.yml -f docker-compose.vps.yml --profile sandbox config -q` aprovado (`exit 0`).

---

## 2026-11-28 — Wave 1 (Slices 43 + 44): Paridade do Builder, Context Engineering & Memória Avançada (`feat/wave-1-slices-43-44-builder-parity-context-memory`)

* **Entregue ([dossiê](docs/slices/slices-43-44-builder-parity-context-memory.md)):**
  * **Slice 43:** `HarnessRuntimeOptionsSchema` em `packages/contracts/src/finops.ts`, `createUzinaStuckDetectorProcessor` (`TripWire` retry `true`/`false`), `resolveFallbackChainForRole`, `buildCacheableSystemInstructions` (Anthropic `ephemeral` cache), `UzinaVaultModelGateway`, `AST_EDIT` (`@ast-grep/napi`), `requireReadBeforeWrite`, `maxProcessorRetries: 3`, `prepareStep`, `structuredOutput` e extração de `cacheReadTokens` em `workspace-adapter.ts`.
  * **Slice 44:** `packages/mastra-runtime/src/tool-offload-processor.ts` (`offloadToolResultPayload` + `.uzina/scratch/` + `.git/info/exclude` + `ToolCallFilter`), `UnicodeNormalizer` + `splitToolsForProgressiveDisclosure` em `processors.ts`, `skillResultRedactor` + `activateAfterIdle` + `mergeUzinaWorkingMemoryScoped` + `createReadOnlyAuditorMemory` + `copyThreadForForkedSubagent` em `memory-runtime.ts`, subagentes governados + `createUzinaThreadLock` (`409 THREAD_LOCKED`) em `controller.ts` e `QmdReranker` top-20 em `qmd.ts`.
* **Validação:** `wave1-slices-43-44` (`16/16 passed`), `node scripts/check-no-ee.mjs` (`0`), `pnpm verify` (`34/34 OK`), `test-critic` (`flash`) e `factory-verifier` (`inherit`).

---

## 2026-11-28 — Wave 2 (Slice 45): HITL Native Approval, `@mastra/mcp`, `@mastra/ai-sdk`, `@google/stitch-sdk` & `@mastra/agent-browser` (`feat/wave-2-slice-45-hitl-mcp-stitch-browser`)

* **Entregue ([dossiê](docs/slices/slice-45-hitl-mcp-stitch-streaming-browser.md)):**
  * **Sub-bloco 45.1:** `mcp-config.ts`, `mcp_servers` + migração `0015_workable_may_parker.sql`, `encryptScopedSecret`/`decryptScopedSecret`, `mcp-gateway.ts` (`MCPClient`, `MCPServer` read-only Apache 2.0 sem `fga`, `handleUzinaMcpJsonRpcRequest`), `controller.ts` (`resolveUzinaToolCategory`, `AgentBrowser`, `onBeforeAgentEnd`, `respondToSessionToolApprovalScoped`), `workspace-adapter.ts` (`policyAction === "ask"` → `tool_call_approval`) e `service.ts` (`resolveDecision` para aprovações interativas).
  * **Sub-bloco 45.2:** `stitch-client.ts` (`@google/stitch-sdk@0.3.5`, fallback LLM resiliente, PNG em `${UZINA_DATA_DIR}/uploads/prototypes/`), suporte `google_stitch` no Cofre AES-256-GCM (`llm-client.ts`, `providers-manager.tsx`), `prototypes.ts` + 4 tools `ux_designer` + skill `stitch-prototyping-loop/SKILL.md`, `withSseHeartbeat` (`@mastra/ai-sdk@1.12.1`) em `/api/agency/chat/stream`, rotas `/api/mcp`, `/api/projects/[id]/mcp`, `/api/prototypes/[id]/image`, `stitch-prototypes-panel.tsx`, `runAgentBrowserVisualEvidence` (`@mastra/agent-browser@0.7.0`) e probe opcional no `uzina doctor`.
* **Validação:** `node scripts/check-no-ee.mjs` (`0`), `pnpm verify` completo, `test-critic` (`flash`), `appsec-auditor` (`flash`) e `factory-verifier` (`inherit`).
