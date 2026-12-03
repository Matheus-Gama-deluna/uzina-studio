# Checklist de Implementação — Uzina Studio (Slices 0–50 Concluídos em `main`)

> **Regra de Ouro:** Não avançar para o Slice N+1 enquanto o Slice N não passar integralmente em `pnpm verify`, tiver seu Dossiê atualizado em `docs/slices/` e for aprovado pelo usuário.
> **Painel de Status:** Consulte `docs/status/ROADMAP_STATUS.md` para a visão executiva consolidada.

- [x] **Fase 0 — Bootstrap, Ambiente & Governança**
  - [x] Ativação do `pnpm` (`12.21.0`) e validação do ambiente local
  - [x] Extração do kit + preservação e mescla de `AGENTS.md` e `.agents/`
  - [x] Adaptação oficial para **Uzina Studio** (`@uzina/*`, CLI `uzina`, `.uzina/`) + ADR-001 e ADR-002
  - [x] Correção do bug de regex em `scripts/check-no-ee.mjs` e validação negativa/positiva
  - [x] Estrutura de controle de fases (`ROADMAP_STATUS.md`, `PROGRESS_LOG.md`, templates e workflow `/execute-slice`)
  - [x] Inicialização Git (`main`) + `.gitignore` robusto
  - [x] Dossiê do Slice 0 (`docs/slices/slice-00-walking-skeleton.md`) revisado via Plan Gate EGM (`readiness` + `design`)

- [x] **Slice 0 — Walking Skeleton** (*Contract-First + Skeleton*)
  - [x] Monorepo `pnpm` + Turborepo + TypeScript strict + `.npmrc` (`save-exact=true`)
  - [x] `@uzina/contracts` base (`HealthCheckSchema`, enums centrais)
  - [x] `@uzina/db` dual-mode (PGlite local single-process `globalThis` + switch `DATABASE_URL` Postgres + `docker-compose.dev.yml`)
  - [x] `apps/web` Next.js App Router + Better Auth + `GET /api/health`
  - [x] `pnpm verify` verde (`check-no-ee`, typecheck, lint, build, testes de integração) + validação visual (`browser`) + `factory-verifier` PASS

- [x] **Slice 1 — Hierarquia, Cofre & UI com MSW** (*Frontend-First + Domain-First*)
  - [x] Seed automático do cliente `"Internos"` e CRUD `Clients → Projects (+ Repos) → Deliverables`
  - [x] Cofre AES-256-GCM + `provider_profiles` (OmniRoute/Direct/Ollama) com testes unitários (encrypt/decrypt/tamper)
  - [x] Telas: Sidebar Hierárquica + Kanban + Lista + Configurações de Provedor (navegáveis com MSW)
  - [x] Contract Drift Check verde contra as rotas reais + QA Visual + `factory-verifier` PASS

- [x] **Slice 2 — OpenCode Bridge, Worktrees & StuckDetector** (*Domain-First + Tests as Data*)
  - [x] `@uzina/opencode-bridge` (`LocalGitWorktreeWorkspace` + `OpenCodeRunner` `plan`/`build` + `role_bindings`)
  - [x] Integração das 8 skills `packages/skills/*/SKILL.md`
  - [x] `StuckDetector` (5 padrões testados via tabela declarativa *Tests as Data*)
  - [x] Teste de integração real criando e limpando worktree em repo temporário

- [x] **Slice 3 — Workflow Mastra, Descoberta & Estúdio Visual Lite** (*Contract-First + Vertical Slice*)
  - [x] `@uzina/mastra-runtime` (LibSQLStore/PostgresStore) + lock atômico SQL
  - [x] `deliverableLifecycleWorkflow` com `suspend()`/`resume()` sobrevivendo a restart
  - [x] Entrevista 2–3 rodadas (5 pilares) + Mapa Brownfield leve + Strategy Router (6 estratégias)
  - [x] Estúdio Visual Lite (Moodboard + uploads em `/api/assets/:id` + `.uzina/DESIGN.md`)
  - [x] Etapa `stage_contract_and_tests` executando antes do `stage_build`

- [x] **Slice 4 — `.uzina/verify`, `security-engine` v1 & Caixa de Decisões** (*Marco Utilizável #1*)
  - [x] Auditor estático de Test Anti-Patterns (`packages/core/src/test-auditor.ts`)
  - [x] `@uzina/security-engine` (Gitleaks, Opengrep/Semgrep, Trivy, OSV-Scanner, Slopsquatting/DDL, SARIF, `skipped_missing_binary`, triagem 3 vereditos)
  - [x] CLI standalone `uzina-sec` (`scan`, `doctor`, `install-tools` — encapsulada em `uzina sec` no Slice 6) + aba Auditoria de Segurança (`/app/security`)
  - [x] Caixa de Decisões HITL (`/app/decisions`) + Pacote de Evidências + `stage_finalize` (branch local / `gh pr create --draft`) — Verify Gate `368 passed | 1 skipped` (`postgres-live.test.ts`), `audit:tests` (`0` violações), `browser` QA **PASS** (`feat/slice-04-verify-security-engine-decisions`)

- [x] **Slice 5 — Co-piloto Executivo & Memória em 3 Escopos** (*Vertical Slice*)
  - [x] Co-piloto Executivo (Mastra `Agent`, read-only + rascunho + trigger scan) no drawer global via SSE
  - [x] Teste comprovando bloqueio de escrita de código e shell no Co-piloto
  - [x] CRUD e injeção automática de `memories` (`org | client | project`) com isolamento comprovado entre clientes — Verify Gate `380 passed | 1 skipped` (`postgres-live.test.ts`), `audit:tests` (`0` violações), `browser` QA **PASS** (`feat/slice-05-copilot-memories`)

- [x] **Slice 6 — Empacotamento, Migração & Release (`npx` + Docker)** (*Marco Fase 1 Completa*)
  - [x] `apps/cli` (`uzina start`, `uzina dev`, `uzina sec`, `uzina db migrate-to-postgres`, `uzina doctor`) + motor idempotente `migrateDatabaseData` em `@uzina/db` (`16` tabelas em ordem topológica)
  - [x] `Dockerfile` multi-stage (com os 4 scanners pré-instalados) + `docker-compose.yml` (`UZINA_STANDALONE=1` validado)
  - [x] GitHub Actions (`ci.yml` + `release.yml` GHCR + npm) + suíte Playwright E2E (`2 passed`) — Verify Gate `400 passed | 1 skipped` (`postgres-live.test.ts`), `audit:tests` (`0` violações) (`feat/slice-06-packaging-release`)


---

## Fase 2 — Codebase Intelligence, Memória QMD & Estúdio Visual (Google Stitch)
> Blueprint: `docs/especificacao-tecnica-fase-2-v1.0.md` · Decisão: `docs/adr/004-codebase-intelligence-qmd-embeddings-stitch.md`
> Cada slice: Plan Gate EGM → Contract-First → TDD → Verify Gate sem cache (`TEST_DATABASE_URL`, `0 skipped`) → QA visual → docs → commit/push/PR.

- [x] **Slice 7 — Motor QMD Híbrido & Embeddings Locais** (`docs/slices/slice-07-qmd-hybrid-memory-local-embeddings.md`)
  - [x] Contratos `qmd.ts` + chunker por headings + RRF + `EmbeddingProvider` (Tests as Data)
  - [x] Tabela `memory_chunks` (FTS + `embedding real[384]`) em PGlite **e** Postgres + migração `0006`
  - [x] Interface `EmbeddingProvider` + fallback determinístico offline (`deterministic-trigram-384`, extensível para ONNX local)
  - [x] `/api/memories/search`, `/api/qmd/reindex`, UI de busca em `/app/memories`, `uzina memory search`
  - [x] Isolamento multi-tenant + redação de segredos comprovados (`421 passed | 0 skipped` + Playwright `2 passed`) (`feat/slice-07-qmd-hybrid-memory`)

- [x] **Slice 8 — Codebase Intelligence (`@uzina/codebase-intel`)** (`docs/slices/slice-08-codebase-intel-ast-graph-provenance.md`)
  - [x] Indexador AST incremental (SHA-256) + esqueleto + Context Tree
  - [x] Tabelas `codebase_*` e `decision_provenance` + hooks `stage_finalize` (`0007_peaceful_grandmaster.sql`)
  - [x] Consultas somente leitura (`/api/projects/[id]/codebase*`) + adaptadores opcionais com degradação `skipped_missing_binary`
  - [x] Redução de tokens ≥ 80% medida em fixture e QA visual em `/app/projects/[id]/code` (`444 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-08-codebase-intel`)

- [x] **Slice 9 — Estúdio Visual 3 Níveis & Google Stitch** (`docs/slices/slice-09-visual-studio-3levels-google-stitch.md`)
  - [x] `DesignPrototypeAdapter` + sanitizador HTML anti-XSS + extrator de tokens W3C (`@uzina/core/prototypes`)
  - [x] Conector Stitch (MCP stdio `shell: false` + importação HTML/Tailwind com `413` > 2 MiB)
  - [x] Preview sandboxed (`CSP default-src 'none'` + `<iframe sandbox="">`) + aprovação/handoff `.uzina/prototypes/` (`464 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-09-visual-studio-stitch`)

- [x] **Slice 10 — Docker Workspace & FinOps de Tokens** (`docs/slices/slice-10-docker-workspace-token-finops.md`) ★ **Fase 2 Completa**
  - [x] `DockerExecutionWorkspace` (hardening `--cap-drop ALL`, `--network none`, `--read-only`, `--user 1001:1001`, limpeza `docker rm -f`) com suíte de contrato
  - [x] `token_savings_events` (`0009_pale_hellion.sql`) + `/api/finops/summary` + painel `/app/finops` + `uzina doctor` (`docker` + `workspaceMode`) (`480 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-10-docker-workspace-finops`)

- [x] **Slice 11 — Configuração Dinâmica de Motores, Embeddings Semânticos & AST Poliglota** (`docs/slices/slice-11-dynamic-engine-config-polyglot-ast-semantic-embeddings.md`)
  - [x] `engine_configs` (`0010_breezy_snowbird.sql`) + `/api/finops/config` (`GET`/`PUT`/`POST`) com hot-reload sem restart de Docker
  - [x] Embeddings semânticos bilíngues PT-BR/EN (`onnx_e5_small`) + fallback `ollama` e `ENGINE_OPTIONS_CATALOG` (Consumo × Benefício)
  - [x] Indexador AST poliglota (`ts_native` vs `polyglot`: `.py`, `.go`, `.rs`, `.sql`, `.java`, `.cs`) + `buildAutoInjectedCodebaseContext` (`prompt_cache`)
  - [x] Painel dinâmico em `/app/finops` + QA visual sem overflow (`487 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-11-dynamic-engines-polyglot-ast`)

- [x] **Slice 12 — Guia de Prontidão, Central Conversacional de Agentes, Model Tiering & Artefatos Cíclicos** (`docs/slices/slice-12-onboarding-conversational-agency-cyclic-workflows.md`)
  - [x] Guia Interativo de Prontidão (`SystemReadinessStatus`) + Equipe de 6 Agentes com Model Tiering (`Tier 3 Pro` vs `Tier 2 Flash`)
  - [x] Central Conversacional Multi-Agente em `/app` (Fluxo Greenfield do zero + Fluxo Brownfield com URL Git remota, Brownfield Scan e AST Poliglota)
  - [x] Inspetor Duplo de Artefatos (Longo Prazo: PRD, Arquitetura/ADR, AST, `DESIGN.md` vs. Táticos de Slice: `specMarkdown`, `blueprintJson`, `evidencePackJson`) com Aprovação e Retorno Cíclico (`Ciclo #2+`)
  - [x] Motor de Ciclo Autônomo sem pular fases com parada obrigatória em `decision_pending` (`494 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-12-autonomous-agency-chat-onboarding`)

- [x] **Slice 13 — Redesign Chat-First no Topo, Estratégia Decidida pelo Arquiteto, Equipe Enxuta/Completa & Portão de Prototipação Visual** (`docs/slices/slice-13-chat-first-top-architect-strategy-visual-gate.md`)
  - [x] Chat Amplo na primeira dobra de `/app` (`7/12`) com Setup compacto expansível e composer `<textarea>` multilinha único
  - [x] `decideOptimalAiStrategy`: Arquiteto de Software decide a estratégia ideal para execução por IA sem exigir escolha manual do usuário
  - [x] Topologia de equipe adaptativa (`Equipe Enxuta MVP · 3` vs `Completa · 6 Especialistas`)
  - [x] Aba `Estúdio & Protótipo` integrada ao lado do Chat com preview `<iframe sandbox="">`, geração automática de protótipo inicial e Portão Visual antes da codificação (`495 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-13-chat-first-architect-strategy-visual-gate`)

- [x] **Slice 14 — Polimento Visual Desktop/Mobile, Fluxo Contínuo & Eliminação de Botões Mortos** (`docs/slices/slice-14-visual-ux-polish-desktop-mobile.md`)
  - [x] Desktop `1440×900` com Chat, Quick-Prompts em 1 linha e botão `Enviar Mensagem` 100% visíveis na primeira dobra (`y + height = 870px`)
  - [x] Mobile `390×844` com Switcher Segmentado (`Chat IA` | `Estúdio` | `Slices`), alvos de toque `>= 40px` e preview `<iframe sandbox="">` responsivo sem scroll horizontal
  - [x] Persistência do histórico do Chat por projeto (`localStorage` + `useSyncExternalStore` sem erro de hidratação SSR), formatação Markdown limpa e estado pós-aprovação visual com avanço direto para `Contratos & TDD`
  - [x] Sincronização bidirecional Kanban ↔ `Slices`, Sidebar `HIERARQUIA (CLIENTES)` clicável, breadcrumbs de `/app/finops` e `/code` corrigidos e redirecionamento em `/app/settings` e `/exec` (`495 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-14-visual-ux-polish-desktop-mobile`)

- [x] **Slice 15 — Conexão Real Multi-LLM, Ping de Credenciais, Prototipação Dinâmica & Polimento Visual Global (2ª Rodada)** (`docs/slices/slice-15-live-llm-connection-visual-polish-r2.md`)
  - [x] Conector Multi-LLM real (`packages/mastra-runtime/src/llm-client.ts`) com descriptografia AES-256-GCM em memória (`Google Gemini`, `OpenAI / OpenRouter`, `Anthropic Direct`, `Ollama Local`) e endpoint `POST /api/providers/test`
  - [x] Redesign de `/app/providers` com 4 cards rápidos em 1 clique, auto-preenchimento de `Base URL` e dos 7 papéis de agentes, presets (`Tiering Pro + Flash` vs `100% Rápido / Free Tier`) e botão `Testar Conexão Real (Ping LLM)`
  - [x] Protótipos visuais adaptados ao domínio (`inferDomainVisualBlueprint` com abas, KPIs e tabelas do domínio) + badge transparente `🟢 LLM Real Ativo` vs `🟡 Modo Simulado Local` no Chat
  - [x] Eliminação da barra de abas duplicada no Mobile `Estúdio`, botão `← Voltar ao Chat do Projeto` (`min-h-9`) em todas as páginas operacionais, `FinOps` no `⌘K` e pré-seleção do projeto ativo no `Co-piloto Executivo` (`495 passed | 0 skipped`, Playwright `2 passed`) (`feat/slice-15-live-llm-connection-visual-polish-r2`)

- [x] **Slice 16 — Redesign Visual Calmo (90/10), Tipografia Confortável (`A- | A | A+`) & Arquitetura em 4 Momentos Dedicados** (`docs/slices/slice-16-calm-ui-typography-four-moments.md`)
  - [x] Disciplina cromática **90/10** (`Calm Precision Dark/Light`), corpo `14px–15px`, controle global `A- | A | A+` (`data-font-scale`) sem erro de hidratação e sidebar retrátil (`CockpitShell` + `active-project-store.ts`)
  - [x] Divisão da Torre de Controle em 4 momentos dedicados: `/app/ideas` (`IdeasHub` estilo Lovable/v0), `/app` (`AgencyCommandCenter` centralizado `max-w-4xl`), `/app/studio` (`VisualStudioWorkspace` com switcher `Desktop | Tablet 640px | Celular 390px` e aba `Referências, Stitch & Workflow`) e `/app/deliverables` (`DeliverablesDocsHub` com abas `Entregas & Slices` e `Documentos`)
  - [x] Verificado com `check-no-ee` (exit `0`), `audit-tests` (`0` violações), `typecheck`, `lint`, `contract-drift.test.ts` (`1 passed`), `build`, Playwright E2E (`2 passed`) e QA visual no `browser` Desktop/Mobile (`feat/slice-16-calm-ui-typography-four-moments`)

- [x] **Slice 17 — Sistema Visual Warm Stone (4 Degraus), `Project Switcher` na Sidebar & Coesão Global** (`docs/slices/slice-17-stone-ui-sidebar-switcher-cohesion.md`)
  - [x] Escala tonal **Warm Stone (`hue 65–75`) em 4 degraus** (Dark e Light) + `.uzina-card` em `globals.css` e `.uzina/DESIGN.md`, preservando laranja âmbar cirúrgico (`1 CTA/tela`)
  - [x] Nova sidebar com `Project Switcher` no topo (`sidebar-project-switcher`), trilha de 5 etapas em `Projeto Ativo` e grupo recolhível `Fábrica & Sistema`; `Co-piloto` reposicionado como atalho discreto no header e `⌘K`
  - [x] Correção do scroll duplo no Chat em `1440×900` (Dark e Light, `y+h = 867.2px <= 900`), remoção de `<select>`/`← Chat` redundantes e unificação visual + tipográfica (`>= 12px`) das 5 páginas operacionais (`/app/memories` modal sob demanda sem UUIDs crus, `/app/providers` cards Stone, `/app/finops` medição manual recolhível, `/app/decisions`, `/app/security`) (`feat/slice-17-stone-ui-sidebar-switcher-cohesion`)

---

## Fase 3 — Cérebro Agêntico Real, Observational Memory & Evolução Mastra

- [x] **Slice 18 — Cérebro Agêntico Real, Observational Memory & Guardrails Processors** (`docs/slices/slice-18-real-agents-observational-memory-processors.md`)
  - [x] Ponte multi-tenant segura do Cofre AES-256-GCM para o Mastra (`model-resolver.ts`) sem mutar `process.env`, com guarda anti-SSRF pré-decriptografia (`errors.ts`, `PATCH /api/providers/[id]`, `llm-client.ts`)
  - [x] Memória episódica/sessão (`@mastra/memory@1.41.2` + `ObservationalMemory` com isolamento `resourceId` e hooks redatores) + tools institucionais tipadas (`workspace-tools.ts`: QMD, AST e entregas com RBAC)
  - [x] Guardrails processors (`processors.ts`: `SecretRedactionProcessor` com holdback + `onTailFlushed`, `ToolSearchProcessor`, `TokenLimiterProcessor`, `defaultStabilityErrorProcessors`)
  - [x] Execução real via `Agent.stream()` no Co-piloto Executivo (`executive-copilot.ts`) e Central da Agência (`agency.ts`), rotas `GET /api/agency/threads` e `POST /api/agency/chat/stream`, MSW/contract-drift e UI SSE (`AgencyCommandCenter` + `CopilotDrawer` com badge `LLM Real` vs `Assistido Local` e `data-om-status`)
  - [x] Verify Gate pós-auditoria verde: `check-no-ee` (`0`), `audit:tests` (`67` arquivos, `208` testes, `0` violações), `pnpm verify` (`34/34` tasks, `527 passed | 1 skipped` `postgres-live.test.ts`), `UZINA_STANDALONE=1` build (`0`), Playwright `test:e2e` (`2 passed`), QA visual (`browser` **PASS**) e revisores (`appsec-auditor`, `egm-codebase-details`, `test-critic` **PASS**) (`feat/slice-18-real-agents-observational-memory-processors`)

- [x] **Slice 19 — Ponte Real Chat ↔ Workflow Durável, `AgentController` & Kanban `Manual | Auto`** (`docs/slices/slice-19-agent-controller-workflow-bridge-kanban-auto.md`)
  - [x] Contratos e migração `0011_flimsy_menace.sql` (`ProjectStageAutomationSchema` com trava `decision_pending: "manual"`, `budgetCapUsd` `numeric(12,6)`, `CodingExecutorModeSchema`, `BackgroundTaskSummarySchema`, `WorkflowAbortResponseSchema`, eventos SSE e rotas de sessão/abort/background-tasks)
  - [x] `UzinaAgentController` (`controller.ts`) com 5 modos literais, `steer()`, `abort()`, `resolveSessionPlanScoped()`, `BackgroundTasksRegistry` (`background-tasks.ts`) e contenção de filesystem + `AgentsMDInjector` + `SkillsProcessor` (`processors.ts`, `workspace-adapter.ts`)
  - [x] Ponte real `advance_cycle` → `deliverableLifecycleWorkflow` (`agency.ts`), `MastraWorkspaceExecutorAdapter` (`codingExecutorMode`), automação por coluna `Manual | Auto`, trava HITL em `decision_pending` e pausa inteligente `budget_cap_pause` com retomada `newBudgetCapUsd`
  - [x] Controles Warm Stone na UI (switches `role="switch"` no Kanban, `Teto Orçamento (USD)`, badge `Tarefas em 2º plano`, `Intervir (Steer)` / `Abortar` / `Aprovar Plano` no Chat, `budget_cap_pause` em Decisões e `Executor de Codificação` em FinOps), MSW + Contract Drift + RBAC completos
  - [x] Gate final pós-remediações verde: `check-no-ee` (`0`), `audit:tests` (`70` arquivos, `224` testes, `0` violações), `pnpm verify` (`34/34` tasks, `558 passed | 1 skipped` `postgres-live.test.ts`), `UZINA_STANDALONE=1` + build padrão (`0`), Playwright `test:e2e` (`2 passed`) e QA visual (`browser` **PASS** em Dark/Light Stone e Mobile) (`feat/slice-19-agent-controller-workflow-bridge-kanban-auto`)


- [x] **Slices 20–25 — Plano Mestre P0–P3** (`docs/planos/plano-mestre-p0-p3-slices-20-25.md`)
  - [x] Finalize Git real, Switcher sincronizado, Estúdio Visual LLM, QMD isolado, Mobile `390px`/A11y, Tool Trace SSE resumível, Semantic Diff, Worktrees GC, AST Symbol Lock, Docker Hot-Reload, Tool Policies (`Allow`/`Ask`/`Deny`) e GitHub PAT Draft PR (`main`)

- [x] **Slice 26 — Controller Dinâmico, SkillsLoader v2 (`agentskills.io`), Playbooks Sênior & Guardrails** (`docs/slices/slice-26-controller-model-resolver-skills-loader-v2.md`)
  - [x] Remoção de `"openai/gpt-4o-mini"` hardcoded em `controller.ts` (`resolveControllerModelForMode` + `dynamicControllerModel` + `getControllerBackingAgent()` + validação IDOR)
  - [x] `skills-loader.ts` v2 (`references/`, `templates/`, `scripts/`, budgets `64`/`1024`/`500`, `loadSkillResource` seguro, `selectNonConflictingSkillsForStage`)
  - [x] Playbooks Sênior (`getRolePlaybookInstructions`) + `createUzinaSkillsCatalogProcessor` + tool `load_uzina_skill`
  - [x] `WorkingMemory` tipada (`AgencyWorkingMemorySchema`) + `SemanticRecall` QMD multi-tenant + `PromptInjectionGuardProcessor` (`NFKC`/zero-width, `processInput`, `processInputStep`, `processToolResult` preservando redação)
  - [x] Verify Gate verde: `check-no-ee` (`0`), `audit-tests` (`84` arquivos, `275` testes, `0` violações), `pnpm verify` (`34/34` tasks), `test-critic`, `appsec-auditor` e `factory-verifier` (**PASS**) (`fix/slice-26-controller-model-resolver-skills-loader-v2`)

---

## Evolução Agêntica v2 — Slices 27 a 34 (`feat/slices-27-34-agentic-evolution-v2`)
> Plano Mestre: `docs/planos/plano-mestre-evolucao-agentes-v2-slices-26-34.md` · Retomada da Onda 3: `docs/status/HANDOFF_CONTINUACAO_ONDA3_SLICES_31_32_34.md`

- [x] **Contratos Zod Consolidados (Slices 27–34)** (`ff08845`)
  - [x] `packages/contracts/src/{role-tools,handoffs-v2,agent-evals,security-v2,governance-v2}.ts` + `tests/slices-27-34-contracts.test.ts` (`14 files, 269 tests passed`)

- [x] **Slice 27 — Biblioteca de 16 Skills Autorais `Apache-2.0` (`docs/slices/slice-27-skills-library-v2-iron-laws-16-skills.md`)** (`4cf36b1`)
  - [x] 8 skills evoluídas + 8 novas skills autorais com Iron Laws, tabelas Red Flags, `references/`, `templates/` e `scripts/check-migration-ddl.mjs`
  - [x] `slice27-skills-catalog-integrity.test.ts` + atualização de `skills-loader.test.ts` (`34 tests passed`)

- [x] **Slice 28 — 14 Tools Especializadas por Papel & RBAC (`docs/slices/slice-28-role-workspace-tools-codebase-design-appsec.md`)** (`4b3ea02`)
  - [x] `role-specialized-tools.ts`, `workspace-tools.ts`, `executive-copilot.ts`, `engineering-agents.ts`, `controller.ts` (`review` read-only + `ToolSearchProcessor`), `processors.ts` (`selectNonConflictingSkillsForStage`)
  - [x] `slice28-workspace-tools-rbac.test.ts` (`49 tests passed`)

- [x] **Slice 33 (Onda 2) — AppSec v2 (`docs/slices/slice-33-appsec-v2-dast-reachability-sbom-agentic-guard.md`)** (`0961fee`)
  - [x] `dast-passive.ts` (+ Nuclei opcional), `reachability.ts` nativo, `sbom.ts` (CycloneDX 1.5 + `syft`), `scanAgenticPromptInjectionNative` (`14/14 passed`)

- [x] **Slice 29 — Handoffs Imutáveis Fases 1, 2 & 2.5 (`docs/slices/slice-29-discovery-architect-ux-structured-handoffs.md`)** (`769d943`)
  - [x] `structured-handoffs.ts` (`ShapeSpec`, `ArchitectBlueprintV2`, UX 3 estágios + `PrototypeComponentManifest`) + `agency.ts` LLM + fallback + wiring `deliverable-lifecycle.ts` (`8/8 passed`)

- [x] **Slice 30 — Builder Harness (`docs/slices/slice-30-builder-harness-test-lock-micro-loop-debug.md`)** (`36fe585`)
  - [x] `migration-safety.ts`, 3-Strikes (`stuck-detector.ts` + `runner.ts`), `Test Lock` + micro-loop allowlisted (`workspace-adapter.ts`) + wiring `deliverable-lifecycle.ts` (`28/28 passed`)

- [x] **Slice 31 — Two-Stage Verifier, Risk Briefing & Retro QMD (`docs/slices/slice-31-two-stage-verifier-adversarial-qa-retro.md`)** (`71cad82`, `b5faf27`)
  - [x] `two-stage-verifier.ts`, `github-pr.ts`, retro QMD, `syncOpenSpecArchive` e wiring completo em `deliverable-lifecycle.ts` (`71cad82`, `9/9 passed`)
  - [x] UI em `/app/decisions` (`DecisionRiskBriefingCard` em `decisions-workbench.tsx` + `slices-31-32-34-ui.test.ts`, `b5faf27`)

- [x] **Slice 32 — CI Evals de Trajetória & Efetividade Agêntica (`docs/slices/slice-32-agentic-ci-evals-trajectory-gates.md`)** (`8475fcd`)
  - [x] `evals/trajectory-evals.ts`, `computeAgentEffectivenessMetricsScoped` (`finops.ts`), `scripts/audit-agent-trajectories.mjs` (`4/4 passed`), API `/api/finops/effectiveness` + `AgentEffectivenessPanel` em `/app/finops` + testes (`slice32-trajectory-evals.test.ts` + `slices-31-32-34-ui.test.ts`)

- [x] **Slice 34 — QA Visual A11y, Mutation/PBT, `skills-lock.json` & Entropia (`docs/slices/slice-34-visual-a11y-mutation-pbt-and-skills-registry.md`)** (`c0ac693`)
  - [x] `skills-lock.ts` (SHA-256), `mutation-pbt.ts`, `visual-a11y-verify.ts` + hook `stageVerify`, `entropy.ts`, CLI `uzina doctor --entropy`, APIs `/api/skills/catalog` e `/api/projects/[id]/entropy` + `SkillsCatalogPanel` + testes (`slice34-skills-lock-entropy.test.ts`, `slice34-visual-a11y-verify.test.ts`, `slices-31-32-34-ui.test.ts`)
  - [x] Gate Final Onda 4: `pnpm verify` (**34/34 OK**), `check-no-ee` (`0`), `audit-tests` (**95 arquivos, 338 testes, 2 suprimidos, 0 violações**), `audit-agent-trajectories.mjs` (**4/4 passed**), auditoria consolidada e atualização dos dossiês 31/32/34 e `docs/planos/dossie-agentes-por-fase-v2.md`

- [x] **Slice 35 — Polimento Visual/UX Pós-QA Real no Navegador & E2E Playwright Populado** (`feat/slices-27-34-agentic-evolution-v2`)
  - [x] Correções P1/P2 em `cockpit-shell.tsx`, `agency-command-center.tsx`, `agency.ts`, `visual-studio-workspace.tsx`, `deliverables-docs-hub.tsx`, `decisions-workbench.tsx`, `finops-dashboard.tsx`, `engine-config-panel.tsx`, `skills-catalog-panel.tsx`, `security-audit-console.tsx`, `providers-manager.tsx`, `memories-manager.tsx`
  - [x] `/*turbopackIgnore: true*/` em `visual-a11y-verify.ts` (**0 warnings Turbopack**) + `apps/web/tests/slice35-qa-polish.test.ts` (`10/10`) + `apps/web/e2e/slices-31-35-qa-polish.spec.ts` (`2/2`)
  - [x] Verify Gate Final: `pnpm verify` (**34/34 OK**), `audit-tests` (**96 arquivos, 343 testes, 2 suprimidos, 0 violações**), `pnpm test:e2e` (**4/4 passed**)

---

## Mobile-First PWA, Voz Bidirecional (STT/TTS), Web Push & VPS HTTPS (`main` ← `feat/slices-36-38-mobile-pwa-voice-notifications`)
> Plano Consolidado: `docs/planos/plano-mobile-pwa-voz-notificacoes-vps-slices-36-38.md` · Guia VPS/Mobile: `docs/deploy-vps-mobile.md`

- [x] **Slice 36 — PWA Instalável, Ergonomia Mobile (`Bottom Tab Bar` + `vaul`) & VPS HTTPS**
  - [x] `manifest.ts`, ícones PNG reais, `public/sw.js` (Turbopack-safe, bypass `/api/*`, `SKIP_WAITING` controlado, Push + App Badging), `/offline` e `POST /api/share`
  - [x] `Bottom Tab Bar` `<768px`, `MobileBottomSheet` (`vaul`), `useVisualViewportKeyboard`, `useVisibilityReconnect`, `useOfflineDraftQueue` (IndexedDB), `useWakeLock`
  - [x] `auth.ts` (`BETTER_AUTH_TRUSTED_ORIGINS` + `useSecureCookies` HTTPS), `next.config.ts` headers, `docker-compose.vps.yml` + `deploy/Caddyfile` (`flush_interval -1`)
  - [x] `apps/web/tests/slice36-pwa-vps-auth.test.ts` (`7/7 passed`)

- [x] **Slice 37 — Voz Bidirecional (STT + TTS + `spokenSummary`) & Captura de Ideias**
  - [x] `packages/contracts/src/voice.ts`, `voiceMode`/`spokenSummary` em `agency.ts`/`copilot.ts`, `packages/mastra-runtime/src/voice-client.ts` (Cofre AES-256-GCM OpenAI/Groq/Kokoro + Gemini `x-goog-api-key`)
  - [x] Rotas `/api/voice/transcribe` (<=15MB em memória + Zod) e `/api/voice/speak` (LRU 5min + fallback `browser_speech`)
  - [x] `voice-browser.ts` (`MediaRecorder` WebM/MP4 iOS, `unlockMobileAudio`, `AnalyserNode` waveform, `MediaSession`), `VoiceComposerControls`, `MessageAudioPlayer`, integração em Agência, Co-piloto, Ideias e Provedores
  - [x] `apps/web/tests/slice37-voice-stt-tts.test.ts` (`6/6 passed`)

- [x] **Slice 38 — Web Push VAPID, Central In-App, Quiet Hours & Quick-Decision Cards**
  - [x] `packages/contracts/src/notifications.ts` (allowlist anti-SSRF), `packages/db/src/schema/notifications.ts` + migração `0014_smiling_joystick.sql`
  - [x] `vapid.ts` (`0600`), `notifications-service.ts` (RBAC, Quiet Hours cruzando meia-noite, purga `404`/`410`), 6 rotas `/api/notifications/*` (anti-IDOR `409`), `NotificationsCenter`, `/app/settings` real e Quick-Decisions em `decisions-workbench.tsx`
  - [x] `apps/web/tests/slice38-notifications-web-push.test.ts` (`8/8 passed`) + `apps/web/e2e/slices-36-38-mobile-pwa-voice-push.spec.ts` + Verify Gate Final (`pnpm verify` **34/34 OK**, `audit-tests` **99 arquivos, 353 testes, 0 violações**, `pnpm test:e2e` **5/5 passed**, `factory-verifier`: **PASS**)
  - [x] Atualização de `README.md`, `.env.example`, `.uzina/steering.md`, `ROADMAP_STATUS.md`, `.uzina/slices-checklist.md` e `PROGRESS_LOG.md` + integração em `main`

---

## Estabilização Pós-Auditoria, Superfície Executiva `/exec`, Voz Neural & Sidecar (`feat/slices-39-42-post-audit-evolution`)
> Dossiê Consolidado: `docs/slices/slices-39-42-post-audit-evolution.md` · Auditoria de Origem: `docs/auditorias/relatorio-simulacao-ui-ux-funcionamento-v1.md`

- [x] **Slice 39 — Estabilização Pós-Auditoria (4 Bugs P1 + Refinos UI P2)**
  - [x] STT Gemini sem vazamento de `thought` (`thinkingBudget: 0` + filtro `part.thought !== true` em `voice-client.ts`)
  - [x] Bundle local SAST `packages/security-engine/rules/uzina-sast-core.yaml` + `--no-git-ignore --config` em `adapters.ts` + `/*turbopackIgnore: true*/` (0 warnings Turbopack) + copy no `Dockerfile`
  - [x] `DEFAULT_DOCKER_WORKSPACE_IMAGE` atualizado para digest verificado `node:22-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb`
  - [x] `memories-manager.tsx` com `useActiveProjectId()` no QMD (`sim-arc2` clique real no botão `qmd-reindex-btn`) + refinos `90/10` (`/app/studio`, `/app/settings`), único `Atualizar` em `/app/finops` e breadcrumb mobile `390px`
  - [x] `apps/web/tests/slice39-post-audit-stabilization.test.ts` (`2/2`) + `packages/opencode-bridge/tests/slice39-docker-image-digest.test.ts` (`1/1`)

- [x] **Slice 40 — Superfície Executiva `/exec` Dedicada & Barreira de Domínio**
  - [x] Contrato `packages/contracts/src/executive.ts` (`ExecutiveProjectOverviewSchema.strict()`) + rota autenticada/multi-tenant `GET /api/exec/overview` (sem `worktreePath`, `branchName`, SARIF, blueprint ou tokens)
  - [x] Página `/exec` (`apps/web/src/app/exec/page.tsx`) + `ExecutiveCockpit` (`max-w-[1040px]`, 5 estados de UI, PRD vivo, timeline, `<iframe sandbox="">` e aprovação 1-toque) + links em `cockpit-shell.tsx` e `command-palette.tsx`
  - [x] `apps/web/tests/slice40-executive-surface.test.ts` (`4/4`) + `apps/web/e2e/slice40-executive-surface.spec.ts` (`1/1`)

- [x] **Slice 41 — Voz Neural Gemini TTS & Trivy Air-Gapped**
  - [x] `wrapPcm16MonoToWav` (RIFF/WAVE 44B, 24kHz mono) + `synthesizeSpeechWithVault` nativo para Google Gemini (`gemini-2.5-flash-preview-tts` via header `x-goog-api-key`) com fallback seguro
  - [x] `buildTrivyFsArgs` (`--cache-dir`, `--skip-db-update`, `--offline-scan`) em `packages/security-engine/src/adapters.ts` + `/data/trivy-cache` no `Dockerfile`
  - [x] `apps/web/tests/slice41-gemini-tts-trivy-offline.test.ts` (`6/6`)

- [x] **Slice 42 — Proxy Restrito `docker-socket-proxy` & Detecção WSL2 em `uzina doctor`**
  - [x] `validateDockerHostEndpoint` + bloqueio em `defaultDockerRunner` em `docker-workspace.ts` + serviço `docker-proxy` (`profiles: ["sandbox"]`, `tecnativa/docker-socket-proxy:0.3`, `internal: true`) em `docker-compose.vps.yml` (validado com `docker compose config -q`)
  - [x] Detecção WSL2 Docker (`wsl -e docker --version`) em `uzina doctor` (`apps/cli/src/cli.ts`)
  - [x] `packages/opencode-bridge/tests/slice42-docker-host-proxy.test.ts` (`11/11`) + `apps/cli/tests/slice42-doctor-wsl2.test.ts` (`2/2`) + `pnpm test:e2e` (`9/9 passed`) + `pnpm verify` (`34/34 OK`)

---

## Plano Mestre Evolução v3 — Wave 1: Slices 43 + 44 (`feat/wave-1-slices-43-44-builder-parity-context-memory`)
> Plano Mestre: `docs/planos/plano-mestre-evolucao-agentes-v3-slices-43-50.md` · Dossiê: `docs/slices/slices-43-44-builder-parity-context-memory.md`

- [x] **Slices 43 + 44 (Wave 1) — Paridade Builder, Context Engineering & Memória Avançada**
  - [x] `HarnessRuntimeOptionsSchema`, `createUzinaStuckDetectorProcessor` (`TripWire`), `buildCacheableSystemInstructions`, `resolveFallbackChainForRole`, `UzinaVaultModelGateway`, `AST_EDIT` (`@ast-grep/napi`), `requireReadBeforeWrite`, `maxProcessorRetries: 3`, `prepareStep`, `structuredOutput` e `cacheReadTokens`
  * [x] `offloadToolResultPayload` + `createUzinaToolResultOffloadProcessor` (`.uzina/scratch/` + `.git/info/exclude`), `ToolCallFilter`, `UnicodeNormalizer`, `splitToolsForProgressiveDisclosure`, `skillResultRedactor`, `activateAfterIdle`, `mergeUzinaWorkingMemoryScoped`, `createReadOnlyAuditorMemory`, `copyThreadForForkedSubagent`, `createUzinaThreadLock` (`409 THREAD_LOCKED`), subagentes governados e `QmdReranker` top-20
  - [x] `packages/mastra-runtime/tests/wave1-slices-43-44.test.ts` (`16/16 passed`) + `node scripts/check-no-ee.mjs` (`0`) + `pnpm verify` (`34/34 OK`)

---

## Plano Mestre Evolução v3 — Wave 2: Slice 45 (`feat/wave-2-slice-45-hitl-mcp-stitch-browser`)
> Plano Mestre: `docs/planos/plano-mestre-evolucao-agentes-v3-slices-43-50.md` · Dossiê: `docs/slices/slice-45-hitl-mcp-stitch-streaming-browser.md`

- [x] **Slice 45 (Wave 2) — HITL Native Approval, `@mastra/mcp`, `@mastra/ai-sdk`, `@google/stitch-sdk` & `@mastra/agent-browser`**
  - [x] Contratos `mcp-config.ts`, `tool_call_approval`, `google_stitch`, `StitchGenerateScreenRequestSchema` + migração `0015_workable_may_parker.sql` (`mcp_servers` + `screenshot_storage_path`)
  - [x] `mcp-gateway.ts` (CRUD AES-256-GCM anti-SSRF, `MCPClient`, `MCPServer` read-only Apache 2.0 puro sem `fga`), `controller.ts` (`toolCategoryResolver`, `AgentBrowser`, `respondToSessionToolApprovalScoped`), `workspace-adapter.ts` + `service.ts` (HITL `tool_call_approval`)
  - [x] `stitch-client.ts` (`@google/stitch-sdk`, fallback LLM resiliente, sanitização XSS reforçada, PNG fora de `public/`), 4 tools `ux_designer`, skill `stitch-prototyping-loop/SKILL.md`, `runAgentBrowserVisualEvidence` + `two-stage-verifier.ts`
  - [x] `withSseHeartbeat` (`@mastra/ai-sdk`), rotas `/api/mcp`, `/api/projects/[id]/mcp`, `/api/prototypes/[id]/image`, UI Estúdio/Provedores e `uzina doctor` probe Stitch CLI

---

## Plano Mestre Evolução v3 — Wave 3: Slices 46 + 47 + 48 (`feat/wave-3-slices-46-47-48-observability-proxy-supervisor`)
> Dossiê Consolidado: `docs/slices/wave-3-slices-46-47-48-observability-proxy-supervisor.md`

- [x] **Slices 46 + 47 + 48 (Wave 3) — Observabilidade, Credential Proxy, Sandbox, Supervisor & Harness Audit**
  - [x] **Slice 46:** `MastraCompositeStore`, `@mastra/observability` (`MastraStorageExporter` + `retainStorageExporterOnPlatform: true` + `SensitiveDataFilter` + `addFeedback`), `PIIDetector`/`SystemPromptScrubber`/`BatchPartsProcessor`/`TokenCostControl`/`ResponseCache`, `captureFailureTraceToDatasetScoped`, `createUzinaTrajectoryScorer` + `compareUzinaExperiments`, `GET /api/finops/traces/summary` e card em `/app/finops`
  - [x] **Slice 47:** `EgressCredentialProxy` (`127.0.0.1:0` + `timingSafeEqual` + anti-SSRF), `UzinaDockerSandbox` + cache por `deliverableId` + `createUzinaDockerRepoTemplate` (BuildKit secrets), `createDurableAgent` opt-in, `createSafeStopWhen`, `run.timeTravel()` (`WORKFLOW_TIME_TRAVEL_ALREADY_CLAIMED` -> `409`) e `recoverActiveRunsOnBoot()`
  - [x] **Slice 48:** `createUzinaAgencySupervisor` + `assertNotSelfApproval`, `UzinaPromptBlocksManager` (`@mastra/editor@0.17.2` Apache-2.0 sem `/ee`), `WebhookSignalProvider` + `evaluateTriageRules` + `POST /api/webhooks/factory` (HMAC + anti-replay), `registerUzinaMaintenanceSchedules`, `backgroundTasks` e `uzina harness audit` (`slice47-credential-proxy` 11/11, `wave3-slices-46-47-48` 13/13, `wave3-finops-webhooks` 3/3)

---

## Plano Mestre Evolução v3 — Wave 4: Slices 49 + 50 (`feat/wave-4-slices-49-50-acp-channels-voice-multirepo-a2a`) ★ Plano v3 Completo
> Dossiê Consolidado: `docs/slices/wave-4-slices-49-50-acp-channels-voice-multirepo-a2a.md`

- [x] **Slices 49 + 50 (Wave 4) — Ecossistema Aberto (ACP/Channels), Voz STS Realtime, Multi-Repo, Speculative Branching & A2A v1.0**
  - [x] **Slice 49:** `acp-channels.ts`, `acp-bridge.ts` (`@mastra/acp@0.4.5` allowlist + fail-closed), `channels-bridge.ts` (HMAC Slack/Telegram/Discord/Teams + replay guard + allowlist), rota `/api/agent-controllers/[id]/channels/[platform]/webhook` e CLI `uzina acp`
  - [x] **Slice 50:** `advanced-factory.ts`, `realtime-voice.ts` (`@mastra/voice-google-gemini-live` + `@mastra/voice-openai-realtime` + fallback Slice 37 + `POST /api/voice/realtime/session`), `multirepo-orchestrator.ts`, `speculative-branching.ts`, `a2a-bridge.ts` (JWS Agent Card + anti-SSRF + `execution_events`, `GET /api/.well-known/[agentId]/agent-card.json` e `POST /api/a2a/[agentId]`) (`wave4-slices-49-50` 11/11, `wave4-acp-channels-a2a-voice` 3/3)

---

## Slice 51-0 — Estabilização do CI, Zero Falso Verde & Integração das Waves 1–4 (pré-requisito do Slice 51)
> Dossiê: `docs/slices/slice-51-0-estabilizacao-ci-integracao-waves.md`

- [ ] **Slice 51-0 — Em andamento**
  - [x] A1. Install limpo do pnpm 12 (`allowBuilds` com `@google/genai` e `protobufjs` negados)
  - [x] A2. Test Lock independente de SO + micro-loop e Stryker/PBT com raiz canônica (testes `slice51-0-*`)
  - [ ] A6. `slice24` e `AgentsMDInjector` com raiz atrás de alias 8.3
  - [ ] A3. Run verde do `Uzina Studio CI` em `main` (link no dossiê)
  - [x] A4. `release.yml` corrigido (`secrets` em `if:` de job invalidava o arquivo) e CI ligado em `fix/**` e `chore/**`
  - [ ] A5. Proteção de branch exigindo o check
  - [ ] B. Zero falso verde (`harness audit`, `acp`, `/api/a2a`, `/api/webhooks/factory`)
  - [ ] C. Inventário das Waves 1–4 com decisão por recurso (Integrar / Experimental / Remover)
  - [ ] D. Canais por plataforma, A2A com assinatura assimétrica, anti-replay persistido
  - [ ] E. Documentação (links `file:///`, contagens, `AGENTS.md`, status experimental)
