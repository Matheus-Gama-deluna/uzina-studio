# Plano Mestre de Evolução Agêntica, Harness Engineering & Mastra v1.85+ / Factory — Uzina Studio (Fase 5 · Slices 43 a 50)

**Base:** `main` (pós-Slice 42 concluído) · **Regra de Execução:** estritamente **1 Vertical Slice por vez** em sua branch dedicada (`feat/slice-4X-...`), seguindo `Plan Gate (EGM)` → `Contract-First (@uzina/contracts)` → `TDD Estrito (RED → GREEN → REFACTOR)` → `PGlite em memória / MSW` → `pnpm verify` + `test-critic` + `appsec-auditor` (quando aplicável) + `factory-verifier`.

---

## 1. Propósito, Governança & Conformidade Estrita Apache 2.0

Este documento consolida:
1. A síntese das teses, ablações e evoluções mais recentes de **Agentes de IA e *Harness Engineering*** (2024–2026) publicadas por Anthropic, OpenAI, Google DeepMind / Cloud AI, centros acadêmicos e times de engenharia em produção;
2. O mapeamento completo das capacidades nativas **Apache 2.0** do **`@mastra/*` (`1.85.0`)**, **Mastra Code**, **Mastra Factory** e protocolos abertos (**MCP**, **ACP** e **A2A v1.0**);
3. O inventário auditado de bugs, assimetrias e lacunas no código atual do **Uzina Studio** (pós-Slice 42);
4. A especificação técnica detalhada dos **Slices 43 a 50**, integrando todas as descobertas das **Rodadas 1, 2 e 3** (incluindo blog/changelog 2026, comunidade/GitHub do Mastra Factory e MCP `mastra-docs`) e pronta para o *Plan Gate* (`egm-implementation-readiness` + `egm-design`) antes da execução individual de cada slice.

### 1.1 Regras Inegociáveis de Execução e Fronteiras
- **Escopo estrito (1 Slice por vez):** nunca iniciar o Slice `N+1` sem que o Slice `N` esteja 100% verificado (`pnpm verify` + `pnpm test:e2e`), documentado em `docs/slices/slice-4X-*.md`, `.uzina/slices-checklist.md`, `docs/status/ROADMAP_STATUS.md` e `docs/status/PROGRESS_LOG.md`, e aprovado pelo usuário.
- **Fronteiras de importação do monorepo:**
  - `@uzina/contracts` não importa nenhum pacote interno `@uzina/*`.
  - `@uzina/db` e `@uzina/core` importam apenas `@uzina/contracts`.
  - `@uzina/opencode-bridge` e `@uzina/security-engine` importam apenas `@uzina/contracts` e `@uzina/core`.
  - `@uzina/mastra-runtime` orquestra os pacotes acima.
- **Regra de processo único no modo local (`PGlite`):** quando `DATABASE_URL` não estiver definida, Painel Next.js e Mastra Runtime rodam no mesmo processo Node.js via singleton `globalThis`.
- **Pinagem estrita:** `save-exact=true` no `.npmrc` e `--frozen-lockfile` no CI.

### 1.2 Conformidade Estrita de Licenciamento (Zero `ee/`)
- **Pacotes Apache 2.0 atualmente instalados:** `@mastra/core@1.85.0`, `@mastra/memory@1.41.2`, `@mastra/pg@1.37.0`, `@mastra/libsql@1.31.1`.
- **Novos pacotes Apache 2.0 previstos neste plano (pinados com `save-exact=true`):**
  - **Slice 43:** `@ast-grep/napi` (habilita `AST_EDIT` estrutural nativo no `Workspace`);
  - **Slice 44:** `@mastra/rag` (opcional, para `rerank()` sobre o top-20 do QMD híbrido);
  - **Slice 45:** `@mastra/mcp` *(estritamente **sem** usar a prop `fga`)* + `@mastra/agent-browser` (`AgentBrowser`) + `@mastra/ai-sdk` (`handleChatStream`, `resumable: true`, `withSseHeartbeat`) + `@google/stitch-sdk` *(Apache 2.0, `google-labs-code/stitch-sdk` — integração oficial com o Google Stitch via `https://stitch.googleapis.com/mcp`)*;
  - **Slice 46:** `@mastra/observability` e `@mastra/evals` *(e opcionalmente `@mastra/otel-exporter`)*;
  - **Slice 47:** `@mastra/docker` *(opcional, caso se opte por `createDockerRepoTemplate` / `DockerFactorySandbox`, ou mantendo adapter próprio `UzinaDockerSandbox` sobre nosso `DockerExecutionWorkspace`)*;
  - **Slice 48:** `@mastra/editor` *(estritamente o runtime programático Apache 2.0 para Prompt Blocks versionados — **PROIBIDO** `@mastra/editor/ee`)*;
  - **Slice 49:** `@mastra/acp` + `@mastra/code-sdk` (servidor ACP) + conectores self-hosted opcionais (`@mastra/slack`, `@mastra/telegram`, `@mastra/discord`);
  - **Slice 50:** `@mastra/voice-google-gemini-live` e/ou `@mastra/voice-openai-realtime` *(e opcionalmente `@mastra/livekit`)*.
- **PROIBIÇÃO ABSOLUTA (`ee/`):** jamais instalar, importar ou referenciar `@mastra/core/auth/ee`, `@mastra/core/agent-builder/ee`, `@mastra/editor/ee`, `server.rbac`, `studio.rbac`, `server.fga`, `studio.fga`, `MastraFGAPermissions` ou `MCPServer.fga`. Toda autenticação e RBAC multi-tenant da Uzina permanece integralmente em **Better Auth + Drizzle ORM**.
- O script `node scripts/check-no-ee.mjs` deve retornar código `0` após toda alteração de dependência ou import.

### 1.3 Recursos Auditados e Explicitamente Descartados (Self-Hosted & Zero-EE)

| Recurso / Pacote Auditado | Motivo Técnico / Legal do Descarte | Alternativa Adotada no Uzina Studio |
| :--- | :--- | :--- |
| **`@mastra/connect`** | Embora o SDK seja Apache 2.0, depende do SaaS pago **Mastra Platform** (`MASTRA_PLATFORM_ACCESS_TOKEN` e proxy OAuth em nuvem com limites de conexões). | **Provider Vault AES-256-GCM** self-hosted + `MastraModelGateway` + conectores diretos. |
| **`PlatformFactorySandbox`, `Browserbase`, `@mastra/browser-firecrawl`** | Dependem de serviços cloud externos proprietários/pagos. | `UzinaDockerSandbox` / `DockerFactorySandbox` + `@mastra/agent-browser` locais. |
| **CLI `mastra factory dev` & módulos `ee/` (`@mastra/editor/ee`, `auth/ee`)** | `mastra factory dev` sobe UI vinculada ao Agent Builder Enterprise (`ee/`); módulos `/ee` exigem licença comercial em produção. | Cockpit próprio `/app` e `/exec` + `@mastra/editor` programático (Apache 2.0) + Better Auth + Drizzle ORM + `node scripts/check-no-ee.mjs`. |
| **`useStateSignals` (Working Memory experimental)** | Marcado como experimental no `@mastra/memory` e **incompatível com templates `version: "vnext"`**. | `WorkingMemory` com schema Zod + `memory.mergeWorkingMemory()` atômico em `@mastra/pg`. |
| **`ModelSelectionProcessor` no meio de sessões de código** | Alternar o modelo entre turnos dentro da mesma thread **invalida o Prompt Cache** (KV-Cache) do provedor LLM. | Roteamento estático por papel/modo antes da sessão (permitido apenas em `scope: "first-step"` no chat). |
| **`Workspace.bm25` / `GraphRAG` substituindo `@uzina/codebase-intel` + QMD** | Nosso grafo AST poliglota e QMD isolado por `projectId` já são determinísticos e leves (vs. `GraphRAG` ~20 MB/1k nós com rebuild O(n²)). | Manter QMD + `@uzina/codebase-intel` e somar apenas `AST_EDIT`, `LSP` e `rerank()`. |

---

## 2. Fundamentos de Pesquisa (2024–2026): Evolução de Agentes & *Harness Engineering*

Entre o final de 2024 e o final de 2026, a engenharia de agentes de IA convergiu para uma equação fundacional:

> **`Agent = Model + Harness`** — O modelo é a **CPU**, a janela de contexto é a **RAM** e o *harness* é o **Sistema Operacional** que governa execução, memória, ferramentas, permissões, sandboxing e verificação.

### 2.1 As 4 Ondas de Evolução (2024 → Fim de 2026)

| Onda | Período | Foco Dominante | Aprendizado Consolidado |
| :---: | :--- | :--- | :--- |
| **1** | Final de 2024 | **Prompt Engineering & Workflows** | *Workflows* determinísticos em código superam agentes autônomos genéricos e frameworks opacos na maioria das tarefas de produção. |
| **2** | Meados de 2025 | **Context Engineering** | Janelas de 200k–1M+ tokens não resolvem memória: surgem *context rot*, *context poisoning*, *distraction* e a *"dumb zone"* (queda de raciocínio após ~40–60% da janela). O gargalo é curadoria dinâmica e acerto de KV-Cache. |
| **3** | Início de 2026 | **Harness Engineering** | Trocar o modelo traz ganhos marginais (~10–15%); redesenhar o *harness* (sensores determinísticos, *skills* progressivas, *sandboxes* descartáveis, compactação/reset) multiplica a confiabilidade em longo horizonte. |
| **4** | Meados–Fim de 2026 | **Harnesses Auto-Otimizáveis & Virtualizados** | Sistemas evoluem o próprio código de *harness* a partir de traços brutos (*AutoHarness*, *Meta-Harness*, *Self-Harness*, *Harness²*) e desacoplam *Brain* stateless, *Hands* descartáveis e *Session* ledger externo (*Managed Agents*, *Codex App Server*). |

### 2.2 Taxonomia ETCLOVG & a "Virada de Plataforma"
- ***Agent Harness Engineering: A Survey* (ACL ARR, Ago/2026):** Ao mapear mais de **170 projetos open-source**, formalizou as **7 camadas ETCLOVG** de um *harness* de produção:
  1. **E — Execution Environment & Sandbox:** containers, worktrees, terminais isolados e contenção de filesystem.
  2. **T — Tool Interface & Protocol:** esquemas tipados e protocolos padronizados (MCP / ACP / A2A).
  3. **C — Context & Memory Management:** janela ativa, *folding*, recuperação sob demanda e memória durável.
  4. **L — Lifecycle & Orchestration:** loops, grafos, subagentes e handoffs.
  5. **O — Observability & Operations:** *traces* estruturados, telemetria e auditoria de trajetória.
  6. **V — Verification & Evaluation:** portões determinísticos, testes, linters e avaliadores independentes.
  7. **G — Governance & Security:** permissões, orçamentos, *human-in-the-loop* e isolamento de segredos.
  - O survey também definiu os **3 trade-offs centrais**: (a) **Trilema Custo–Velocidade–Qualidade**, (b) **Trade-off Capacidade–Controle** e (c) **Problema do Acoplamento de Harness (*Harness Coupling*)** — *scaffolding* desenhado para compensar fraquezas de uma geração de modelo vira peso morto quando o modelo seguinte internaliza a habilidade.
- ***Harness Engineering: Anatomy, Architecture, and Evolution of Coding Agents* ([arXiv:2609.00006](https://arxiv.org/abs/2609.00006), Set/2026):** Barbaste, Darrigol, Vu e Wiltberger auditaram o código-fonte de **11 agentes de produção** (Claude Code, Codex CLI, Gemini CLI, OpenHands etc.), documentando a **"virada de plataforma" (*platform turn*)**: os *harnesses* deixaram de ser *wrappers* simples de `tool_use` para se tornarem *runtimes* completos com *event buses*, *hooks*, registros de *skills* e orquestração multi-agente.

### 2.3 Evidências Empíricas & Estudos de Ablação (2026)
- **O "Harness Tax" (Modelo constante, Harness variável):**
  - Oscilações de **13 a 20+ pontos no Terminal-Bench** e **5 a 10+ pontos no SWE-bench** mantendo exatamente os mesmos pesos de modelo; variações apenas no código do *harness* em *Meta-Harness* geraram diferenças de até **6×**.
  - **Escala inversa sob contexto curto (32k tokens):** *harnesses* sem gestão mecânica perdem **60% a 78% das execuções** por estouro de contexto — modelos maiores chegam a falhar *mais* por gerarem trajetórias e saídas de tool mais longas.
  - Consolida-se o conceito de **Shared Solver**: benchmarks devem avaliar o par `(Modelo, Harness)`.
- **Ablação *NanoHarness* (*Beyond the Model*, Hu et al., Set/2026):**
  - **Ferramentas estruturadas + buscas em paralelo** produzem o ganho mais estável em todos os benchmarks (cortando turnos e timeouts).
  - **Subagentes especializados + planejamento explícito** agregam alto valor em tarefas multi-etapa complexas (*Terminal-Bench*), com retorno decrescente em *bug fixes* simples.
  - **Compressão cega de contexto é faca de dois gumes:** evita estouro em janelas curtas, mas **degrada tarefas abertas de repositório inteiro** ao apagar nuances sutis de código.
- **Casos industriais de referência:**
  - **Vercel `d0` (*We Removed 80%*, final de 2025):** cortar ~80% de 18+ ferramentas especializadas e dar *sandbox* Unix/bash sobre camada semântica elevou sucesso de **80% para 100%**, acelerou **3,5×** e cortou tokens.
  - **LangChain *Deep Agents* (2026):** mantendo o mesmo modelo base, adicionar planejamento explícito (`write_todos`), descarregamento para filesystem virtual, subagentes e middleware de verificação elevou o score no *Terminal Bench 2.0* de **52,8% para 66,5%**.

### 2.4 Compilado de Referências Canônicas (Laboratórios & Comunidade)

| Origem | Documento / Estudo | Ano | Aprendizados-Chave Aplicados ao Plano v3 |
| :--- | :--- | :---: | :--- |
| **Anthropic** | *Building Effective Agents* / *Effective Context Engineering* | 2024–25 | Separar *Workflows* vs. *Agents*; menor conjunto de tokens de alto sinal; recuperação *just-in-time*; ergonomia de ACI. |
| **Anthropic** | *Effective Harnesses for Long-Running Agents* & *Harness Design for Long-Running App Dev* | 2025–26 | Quebrar *self-praise bias* com tríade **Planner → Generator → Evaluator**; contratos **Default-FAIL** exigindo evidência concreta (Playwright/logs); **resets limpos** entre fases com artefatos de handoff vencem compactação infinita (*context anxiety*). |
| **Anthropic** | *Scaling Managed Agents: Decoupling the Brain from the Hands* | Abr/2026 | Separar **Brain** (*stateless*), **Hands** (containers descartáveis *cattle, not pets*) e **Session** (log *append-only* externo). |
| **Anthropic** | *Agent Skills*, *Lessons from Building Claude Code*, *Demystifying Evals* | 2025–26 | *Progressive disclosure* em diretórios de *skills*; ciclo **Gather → Act → Verify** com reversibilidade; *evals* sobre trajetória inteira. |
| **OpenAI** | *Harness Engineering: Leveraging Codex in an Agent-First World* (Ryan Lopopolo) | Fev/2026 | Base ~1M linhas sem código manual em 5 meses: mapa hierárquico (`AGENTS.md` modular), **Princípio da Catraca (*Ratchet*)** (erro repetido vira regra/linter/teste permanente, nunca só novo prompt), coleta de lixo automatizada. |
| **OpenAI** | *Unrolling the Codex Agent Loop* (*Shell + Skills + Compaction*) & *Codex App Server* | 2026 | Shell em sandbox supera wrappers rígidos; *skills* sob demanda; compactação com descarregamento; servidor JSON-RPC bidirecional multi-superfície. |
| **Google DeepMind** | *AutoHarness* ([arXiv:2603.03329](https://arxiv.org/abs/2603.03329) — Lou, Murphy et al.) | Mar/2026 | 78% das derrotas de Gemini-2.5-Flash em xadrez eram movimentos ilegais. Síntese iterativa de **harness verificador em código** zerou ações ilegais em 145 jogos do TextArena e fez **Gemini-2.5-Flash + harness** superar **Gemini-2.5-Pro** e **GPT-5.2-High**. |
| **Google Research / Cloud AI** | *Context Engineering: Sessions & Memory* / *ADK 2.0* / *Towards a Science of Scaling Agent Systems* / **Harness²** ([arXiv:2610.14224](https://arxiv.org/abs/2610.14224)) | 2025–26 | `InvocationContext` (sessão, artefatos, memória dupla); excesso de agentes degrada raciocínio sequencial; *Harness²* aplica dupla recursão (*Propose–Probe–Compose* + biblioteca entre tarefas) sem ground-truth em tempo de teste. |
| **Stanford / MIT / Krafton** | **Meta-Harness** ([arXiv:2603.28052](https://arxiv.org/abs/2603.28052) — Yoonho Lee et al.) | Mar/2026 | *Agentic proposer* lê **traços brutos e `stderr` em filesystem** (sem compressão cega) para reescrever o código do *harness*: **+7,7 pts** com **4× menos tokens** em classificação; **#1 no TerminalBench-2** com Haiku 4.5 (37,6%) e **76,4%** com Opus 4.6. |
| **Peking Univ. / Shanghai AI Lab** | **Life-Harness** ([arXiv:2605.22166](https://arxiv.org/abs/2605.22166)) & **Self-Harness** ([arXiv:2606.09498](https://arxiv.org/abs/2606.09498)) | Mai–Jun/2026 | Adaptação runtime de falhas em contratos/*skills*/regulação de trajetória; autoaperfeiçoamento pelo próprio modelo (*Weakness Mining → Proposal → Regression Gate*). |
| **Thoughtworks / Hashimoto** | *Harness Engineering* (Mitchell Hashimoto, Fev/2026; Birgitta Böckeler & Martin Fowler) | 2026 | Framework cibernético **Guides (*feedforward*)** vs. **Sensors (*feedback*)**; separação *builder harness* vs. *user harness*. |
| **Manus / Cursor / NOOA / Letta** | *KV-Cache Engineering* (Manus), *Dynamic Context Discovery* (Cursor), *NOOA* (NVIDIA), *MemFS* (Letta Code) | 2025–26 | Estabilidade de prefixo para KV-Cache; resultados grandes gravados em arquivo / passados por referência; memória versionada em Git + consolidação em *sleep-time*. |
| **Cognition / Stripe / HumanLayer / Breunig / Schmid** | *Don't Build Multi-Agents*, *Minions*, *12-Factor Agents* + *FIC*, *How Contexts Fail*, *Agent = OS* | 2025–26 | Subagentes só com justificativa clara; blueprints híbridos (*1.300+ PRs/semana* na Stripe); evitar *dumb zone* via *Frequent Intentional Compaction*; 4 falhas de contexto (*poisoning, distraction, confusion, clash*). |
| **Mastra Factory / Shipyard** | *Mastra Factory (Beta 2026)* & Comunidade `mastra-ai` | 2026 | *Triage Rules Engine* declarativo no intake, **Multi-Repo Worktrees**, **anti-autoaprovação estrutural** (Builder nunca aprova o próprio PR) e **Durable Dataset Experiments** com comparação A/B. |
| **Segurança Zero-Trust** | *Final-Consumer Rule* & *Credential Proxies* | 2026 | Sandboxes e processos de agente **jamais recebem API keys reais em `env`**: proxy local no egresso injeta a credencial do cofre apenas na saída autorizada. |

---

## 3. Mapa de Capacidades do Mastra `1.85.0`, Mastra Code & Mastra Factory (Apache 2.0)

Levantamento verificado nas **Rodadas 1, 2 e 3** (MCP `mastra-docs`, changelog/blog 2026 e comunidade `mastra-ai`), excluindo estritamente módulos `ee/` e nuvem fechada:

### 3.1 Primitivas Nativas Disponíveis por Domínio
- **Processors, Guardrails & Controle de Step (`@mastra/core/processors`):**
  - `Processor`: hooks `processInput`, `processInputStep`, `processLLMRequest` *(transiente — não muta memória)*, `processLLMResponse`, `processOutputStep`, `processOutputResult`, `processOutputStream`, `processAPIError`.
  - `prepareStep`: shorthand por step (`({ stepNumber, model, steps }) => ({ model?, tools?, toolChoice?, structuredOutput?, system? })`), ideal para separar turnos de *tool-calling* do turno final de `structuredOutput`.
  - `TokenLimiterProcessor` (`limit`, `trimMode: "best-fit" | "contiguous" | "memory-only"`, `strategy: "truncate" | "abort"`).
  - `ToolCallFilter({ exclude?, filterAfterToolSteps?, preserveModelOutput? })`: oculta chamadas/resultados antigos apenas em `processLLMRequest`, preservando memória e histórico da UI.
  - `ToolSearchProcessor({ tools, includeResolvedTools?, search: { topK, minScore, autoLoad }, storage: "in-memory" | "context", filter? })`: injeta `search_tools` + `load_tool` preservando o prefixo do prompt cache.
  - `SkillsProcessor` / `SkillSearchProcessor` / `AgentsMDInjector`.
  - Guardrails e Proteções: `UnicodeNormalizer`, `PromptInjectionDetector`, `SystemPromptScrubber` (`bufferSize: 200`), `PIIDetector`, `ModerationProcessor`, `BatchPartsProcessor`, `TokenCostControl` (janelas `1h/6h/24h/7d/30d/365d` por organização/projeto/usuário), `ResponseCache` (Beta) e **`TripWire`** (`abort(reason, { retry?: boolean, metadata? })`).
- **Model Router, Fallbacks, Caching & Structured Output (`@mastra/core/llm` & `agent`):**
  - **Fallback Chain (`Agent({ model: [...] })`):** array de `ModelWithRetries` (`{ model, maxRetries?, modelSettings: { timeout: { firstChunkMs, stepMs, totalMs } }, providerOptions?, headers? }`) com failover automático em `429`, `5xx` ou timeout.
  - **`MastraModelGateway`:** classe plugável em `AgentController.gateways` para rotear modelos privados do Provider Vault (`vault/provider/model`) com `resolveAuth()` dinâmico e tabela `pricing` FinOps.
  - **Prompt Caching & Reasoning por Bloco:** `instructions: [{ role: "system", content, providerOptions }]` com `cacheControl` (Anthropic), `promptCacheKey`/`promptCacheRetention` (OpenAI) e `cachedContent` (Google), além de *reasoning/thinking* unificado.
  - **`structuredOutput` avançado:** `{ schema, model?, useAgent?, jsonPromptInjection?, instructions?, errorStrategy: "strict" | "warn" | "fallback", fallbackValue? }`.
- **Memória Avançada, Thread Forking & `@mastra/rag`:**
  - `ObservationalMemory`: `retrieval` (registra tool `recall` sob demanda), `activateAfterIdle: "auto" | number`, `activateOnProviderChange`, `observation.extract` / `reflection.extract` (`new Extractor({ name, instructions, schema, onExtracted })`), `ModelByInputTokens`, `WorkingMemoryExtractor`, `skillResultRedactor` (`@mastra/memory/hooks`) e emissão do evento **`DataOmObservationEndPart`** para telemetria ao vivo na UI.
  - `memory.mergeWorkingMemory(...)` + `memory.supportsAtomicWorkingMemoryMerge()` (*deep-merge* atômico em `@mastra/pg`).
  - **Thread Forking SQL Nativo & Proteção Física (`@mastra/memory`):** `memory.copyThread()` (`INSERT ... SELECT` direto no PG/LibSQL sem carregar histórico em RAM), `memory.cloneThread()`, **`readOnly: true`** (bloqueia escrita de mensagens e remove `updateWorkingMemory` para auditores/leitores), e filtros de metadata no `semanticRecall` (`$eq`, `$in`, `$and`, `$or`).
  - `@mastra/rag`: `rerank(results, query, model, { weights: { semantic, vector, position }, topK })` e `MDocument.chunk({ strategy: "semantic-markdown" | "recursive" | ... })`.
- **Workflows, Loop Ergonomics & Storage Composto (`@mastra/core/workflows`, `agent`, `storage`):**
  - `run.timeTravel(opts)` & `run.timeTravelStream(opts)` (inclusive `perStep: true`), `mastra.restartAllActiveWorkflowRuns()`, `MastraNonRetryableError`, `bail(payload)`, `stateSchema` + `updateState(partial)`, `.foreach(step, { concurrency })`, `run.observeStream()`.
  - **`createStep(agent, { structuredOutput })`**, **`stopWhen`** (condições de parada customizadas), **`eagerToolExecution: boolean`** (default `true`).
  - **`MastraCompositeStore` (`@mastra/core/storage`):** roteia 22+ domínios (`memory`, `workflows`, `datasets`, `experiments`, `promptBlocks`, `observability`, etc.) para backends distintos em alta escala.
- **Orquestração, Frontend Streaming, Voice Realtime, ACP, A2A & Mastra Factory:**
  - `AgentController` & `Session`: `modes`, `subagents` (`forked: true`), `toolCategoryResolver`, `session.permissions`, `respondToToolApproval`, `respondToToolSuspension`, `onBeforeAgentEnd`, `stateSchema`, `steer()`, `followUp()`, `queueMessage()`, `queueSignal()`, `channels`, `gateways`, `intervalHandlers`, `omConfig`, `subagents.model.*`, e `AgentControllerDisplayState`.
  - **Signals, Schedules & Background Tasks:** `WebhookSignalProvider` / `TaskSignalProvider`, `mastra.schedules` (`mastra.startWorkers()`), `Mastra({ backgroundTasks })` (`deferred` / `awaited` / `foreground`, `backpressure`, `untilIdle`).
  - **Supervisor `Agent`** (`agents` + `delegation` + `enableResultReferences: true`) + **`goal`** + **Durable Agents** (`createDurableAgent` — **Beta**).
  - **Workspace & Factory:** `AST_EDIT` (`@ast-grep/napi`), `mastra_workspace_lsp_inspect` (`lsp`), `maxOutputTokens` por tool, `requireReadBeforeWrite`, `writeLockTimeoutMs`, `sandboxCacheKey`, `sandbox.snapshot()`, `LocalSandbox` (`seatbelt` / `bwrap`), `DockerFactorySandbox` + `createDockerRepoTemplate` (Docker Build Secrets).
  - **Browser Determinístico (`@mastra/agent-browser`):** `AgentBrowser({ scope: "thread", screencast, recording })` com Accessibility Tree + refs `@e5`, `browser.setCookies()` fora do LLM e gravação Motion-JPEG AVI sem `ffmpeg`.
  - **Streaming Resumível Next.js (`@mastra/ai-sdk`):** `handleChatStream`, `resumable: true`, `withSseHeartbeat(15000)`, partes `data-tool-call-approval`, `data-tool-call-suspended`, `data-tool-agent-step` e `stream.objectStream`.
  - **Protocolos Abertos (`@mastra/mcp`, `@mastra/acp`, `@mastra/code-sdk`, `@mastra/core/a2a`):** `MCPClient` / `MCPServer` *(sem `fga`)*, `AcpAgent` / `createACPTool` + `acpMain`, e **A2A v1.0** (`A2AAgent`, `/api/.well-known/:agentId/agent-card.json`, assinatura JWS).
  - **Observabilidade, Datasets, Experiments & Prompt Blocks (`@mastra/observability`, `@mastra/evals`, `@mastra/core/datasets`, `@mastra/editor` Apache 2.0):** `MastraStorageExporter`, `SensitiveDataFilter`, `addFeedback`, `createScorer()`, `runEvals()`, `extractTrajectoryFromTrace()`, `mastra.datasets`, **`durable: true` em experimentos**, **`compareExperiments({ experimentIds, baselineId })`**, e **`MastraEditor`** (`draft`/`published` de Prompt Blocks no banco — *sem `/ee`*).
  - **Voz Speech-to-Speech Realtime (`@mastra/voice-google-gemini-live`, `@mastra/voice-openai-realtime`, `CompositeVoice`, `@mastra/livekit`):** sessões WebSocket/WebRTC bidirecionais isoladas via `voice: ({ requestContext }) => ...` com *tool calling* ao vivo e *barge-in* (`interrupt`).
  - **Google Stitch — Prototipação AI-Native (`@google/stitch-sdk` Apache 2.0, MCP Remoto & CLI):**
    - SDK TypeScript `@google/stitch-sdk` (`Stitch`, `StitchToolClient({ apiKey, baseUrl: "https://stitch.googleapis.com/mcp", timeout: 300_000 })`, `createProject`, `project.generate`, `screen.getHtml()`, `screen.getImage()`);
    - Servidor MCP remoto oficial `https://stitch.googleapis.com/mcp` (16 tools: `create-project`, `get-project`, `delete-project`, `generate-screen` / `generate_screen_from_text`, `edit-screens`, `generate-screen-variants`, `create-design-system`, `apply-design-system`, `download-screen-file`, incluindo extração de Design System a partir de URLs vivas em projetos brownfield);
    - CLI opcional `@google/stitch` (`stitch login`, `stitch config set apiKey`, `stitch generate screen`, `stitch status`) + companion `@google/design.md` (`npx @google/design.md export --format tailwind DESIGN.md`) + referências conceituais das skills `google-labs-code/stitch-skills` (`stitch-design`, `stitch-build`/`stitch-loop`, `stitch-utilities`).

### 3.2 Gotchas Técnicos Mapeados Preventivamente

> [!CAUTION]
> **11 Armadilhas da API do Mastra `1.85.0` e Google Stitch que exigem tratamento explícito nos Slices 43–50:**
> 1. **`TripWire` (`abort(reason, { retry: true })`):** em *input/output processors*, o retry **só é executado se `maxProcessorRetries` for informado explicitamente** no `Agent` ou na chamada (o default implícito `3` vale apenas para `processAPIError` em *error processors*).
> 2. **`MastraStorageExporter`:** desliga-se automaticamente quando `MASTRA_DEPLOYMENT_ID` existe no ambiente — configurar obrigatoriamente `retainStorageExporterOnPlatform: true`.
> 3. **`MCPClient` & `MCPServer`:** fixar `forwardInstructions: false` e `inheritDefaultEnv: false` no `MCPClient` (evita *indirect prompt injection* e vazamento de `process.env`); nunca passar `fga` ao `MCPServer` (exige `@mastra/core/auth/ee`).
> 4. **`createDurableAgent` (Beta):** proteger atrás de *feature flag* explícita (`UZINA_DURABLE_BUILDER=true` / `EngineConfigSchema.durableBuilderEnabled`) até maturação completa.
> 5. **`run.timeTravel()`:** renomear IDs de steps anteriores quebra o replay sobre snapshots antigos; chamadas concorrentes disparam `WORKFLOW_TIME_TRAVEL_ALREADY_CLAIMED` (tratar com lock otimista).
> 6. **`TokenCostControl`:** exige storage de observabilidade com `getMetricAggregate` e contabiliza apenas spans do tipo `'agent'`.
> 7. **`ModelSelectionProcessor`:** alternar modelos no meio da execução quebra o Prompt Cache — proibir no Builder e usar apenas `ModelWithRetries` para fallback em falhas.
> 8. **`stopWhen`:** erro lançado dentro de um predicado `stopWhen` rejeita `fullStream` sem emitir chunk `error`/`finish` — encapsular sempre em `try/catch` defensivo.
> 9. **`onStepFinish` + `structuredOutput`:** `onStepFinish` fica indisponível quando `structuredOutput` está ativo no stream — coletar telemetria por `onFinish` ou spans de `@mastra/observability`.
> 10. **Protocolo A2A (`@mastra/core/a2a`):** task store e push configs padrão são *in-memory* (não persistem entre réplicas/restarts) — persistir estado de tarefas A2A em `execution_events` ou limitar a chamadas curtas.
> 11. **Google Stitch (`@google/stitch-sdk` / MCP):** opera sob cotas diárias/mensais do Google Labs e a geração de telas leva 15–60s (jamais usar timeout de 8s; fixar 120–300s). Sempre manter fallback automático para `generateVisualPrototypeHtmlWithLlm` em caso de `429`/offline/ausência de chave; sanitizar 100% de `screen.getHtml()` com `sanitizePrototypeHtml` (anti-XSS) + `<iframe sandbox="">` e gravar `screen.getImage()` em `${UZINA_DATA_DIR}/uploads/prototypes/` (nunca em `apps/web/public/`).

---

## 4. Inventário Auditado de Bugs, Assimetrias e Lacunas (Pós-Slice 42)

Todos os itens abaixo foram verificados diretamente no código-fonte atual:

| ID | Localização Exata no Código | Diagnóstico Real | Slice Alvo |
| :--- | :--- | :--- | :---: |
| **GAP-V3-01** | [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L1274) vs. [runner.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/runner.ts#L291-L305) | `MastraWorkspaceExecutorAdapter` retorna `stuckAlert: null` hardcoded; `StuckDetector` + *3-Strikes Scientific Debugging* roda apenas no `OpenCodeRunner`. | **Slice 43** |
| **GAP-V3-02** | [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L1225-L1228) | Builder Mastra roda apenas com `SecretRedactionProcessor` + `AgentsMDInjector`, sem `UnicodeNormalizer`, `PromptInjectionGuardProcessor` nem `TokenLimiterProcessor`. | **Slice 43** |
| **GAP-V3-03** | [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L1246-L1280) | `structuredOutput` extraído por regex frágil em vez de `structuredOutput: { schema }` nativo; `cacheReadTokens: 0` hardcoded cega a telemetria FinOps de KV-Cache. | **Slice 43** |
| **GAP-V3-04** | [processors.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/processors.ts#L780-L792) & [controller.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/controller.ts#L381-L409) | `ToolSearchProcessor` recebe `tools: {}` (vazio); `AgentController` fixa `createUzinaSkillsCatalogProcessor({ role: "software_architect" })` para todos os modos; `threadLock.acquire` retorna silenciosamente quando há lock ativo. | **Slice 43** |
| **GAP-V3-05** | [processors.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/processors.ts#L794-L799) | Gestão de contexto depende só de truncamento `best-fit` (96k/24k), sem *Tool Result Offloading* para arquivo (`.uzina/scratch/`) nem `ToolCallFilter({ preserveModelOutput: true })`. | **Slice 44** |
| **GAP-V3-06** | [memory-runtime.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/memory-runtime.ts#L116-L164) | `WorkingMemory` sem `mergeWorkingMemory()` atômico em `@mastra/pg`; `ObservationalMemory` sem `Extractor`, `retrieval` sob demanda, `activateAfterIdle: "auto"` nem `skillResultRedactor`. | **Slice 44** |
| **GAP-V3-07** | [controller.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/controller.ts#L393) | `disableBuiltinTools: ["subagent"]` impede subagentes *forked* read-only e delegação isolada; ausência de `onBeforeAgentEnd` como *Verification Oracle* leve. | **Slice 44** |
| **GAP-V3-08** | [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L995-L1012) | `toolPolicies` com valor `"ask"` apenas rejeita a chamada com erro em vez de suspender para aprovação HITL real (`requireApproval` / `respondToToolApproval`). | **Slice 45** |
| **GAP-V3-09** | [package.json](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/package.json) & [two-stage-verifier.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/stages/two-stage-verifier.ts) | `@mastra/mcp` ausente; Verifier Stage 2 ainda não aciona **Playwright MCP** via `MCPClient` para evidência interativa, nem há `MCPServer` opcional autenticado. | **Slice 45** |
| **GAP-V3-10** | [service.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/service.ts#L378-L386) & [trajectory-evals.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/evals/trajectory-evals.ts#L473-L630) | Zero uso de `@mastra/observability` (`MastraStorageExporter`, `addFeedback`); `trajectory-evals.ts` roda desconectado dos traces reais de produção (`mastra.datasets` + `@mastra/evals`). | **Slice 46** |
| **GAP-V3-11** | [runner.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/runner.ts#L191-L219), [transport.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/transport.ts#L345-L385) & [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L884-L889) | `apiKey` real do cofre vai para o processo OpenCode sem *Zero-Trust Credential Proxy*; Builder Mastra desiste de Docker e cai em fallback; Builder efêmero sem `createDurableAgent`. | **Slice 47** |
| **GAP-V3-12** | [agency.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/agency.ts) (3.686L) & [deliverable-lifecycle.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workflows/deliverable-lifecycle.ts) (5.119L) | Orquestração manual extensa sem Supervisor nativo (`agents` + `enableResultReferences`), sem `goal` loop, sem ingestão de `signals` estilo Mastra Factory e sem `uzina harness audit` (*Meta-Harness*/*Self-Harness*). | **Slice 48** |
| **GAP-V3-13** | [model-resolver.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/model-resolver.ts) & [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L1125-L1140) | Resolve apenas 1 modelo por papel sem Fallback Chain (`ModelWithRetries`) nem `MastraModelGateway` unificado; `Workspace` sem `AST_EDIT` (`@ast-grep/napi`), `LSP` nem `prepareStep`. | **Slices 43–44** |
| **GAP-V3-14** | [visual-a11y-verify.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/stages/visual-a11y-verify.ts) & [two-stage-verifier.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/stages/two-stage-verifier.ts) | QA Visual não aproveita `@mastra/agent-browser` (Accessibility Tree `@e5`, `setCookies()` fora do LLM, gravação de evidência em vídeo AVI). | **Slice 45** |
| **GAP-V3-15** | [deliverable-lifecycle.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workflows/deliverable-lifecycle.ts#L1444) & [docker-workspace.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/docker-workspace.ts) | Sem `run.timeTravel()` no fluxo "Pedir ajuste" nem `restartAllActiveWorkflowRuns()`; containers executam a frio (`docker run --rm`) sem `sandboxCacheKey` / `createDockerRepoTemplate`. | **Slice 47** |
| **GAP-V3-16** | [background-tasks.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/background-tasks.ts) & [cli.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/cli/src/cli.ts) | Ausência de `mastra.schedules` (cron persistido para `entropy`/`harness audit`/AppSec), `Mastra({ backgroundTasks })` nativo, protocolo bidirecional `@mastra/acp` e `AgentController.channels` self-hosted. | **Slices 48–49** |
| **GAP-V3-17** | [memory-runtime.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/memory-runtime.ts) & [controller.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/controller.ts) | Não usa `memory.copyThread()` (SQL `INSERT ... SELECT` zero-RAM) para *forking* nem `readOnly: true` para blindar memória de auditores (`security_reviewer` / Co-piloto). | **Slices 44 & 50** |
| **GAP-V3-18** | [route.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/app/api/agency/chat/stream/route.ts) | Streaming SSE da agência sem `@mastra/ai-sdk` (`resumable: true`, `withSseHeartbeat(15000)`, `DataOmObservationEndPart`, `data-tool-call-approval` e `stream.objectStream`). | **Slice 45** |
| **GAP-V3-19** | [storage.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/storage.ts), [trajectory-evals.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/evals/trajectory-evals.ts) & [deliverable-lifecycle.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workflows/deliverable-lifecycle.ts) | Sem `compareExperiments` / experimentos `durable: true`, sem `MastraCompositeStore` opcional para isolar telemetria pesada, sem Prompt Blocks versionados (`@mastra/editor` Apache 2.0), sem *Triage Rules Engine* declarativo nem trava formal de anti-autoaprovação Builder vs. PR Review. | **Slices 46 & 48** |
| **GAP-V3-20** | [voice-client.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/voice-client.ts) & [workspace.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/workspace.ts) | Voz limitada a turno STT/TTS (sem STS realtime com *barge-in*), projetos limitados a 1 repositório por entregável (sem *Multi-Repo Worktrees*), sem *Speculative Branching* paralelo e sem interoperabilidade **A2A v1.0**. | **Slice 50** |
| **GAP-V3-21** | [prototypes.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/prototypes.ts#L338-L480) & [stitch-prototypes-panel.tsx](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/components/stitch-prototypes-panel.tsx) | `runStitchMcpStdio` tenta executar binário local `stitch-mcp --stdio` com timeout curto (`8000ms`), sem `STITCH_API_KEY` e chamando apenas `list_screens` (sem gerar, editar, criar variantes, baixar screenshot PNG nem sincronizar `DESIGN.md` via `@google/stitch-sdk` / `https://stitch.googleapis.com/mcp`). | **Slice 45** |

---

## 5. Arquitetura Alvo & Mapa Visual da Trilha (Slices 43 → 50)

```mermaid
flowchart TB
    subgraph Intake["Ingestao, Canais, Voz & Protocolos (Estilo Mastra Factory)"]
        UI["Cockpit /app, /exec & @mastra/ai-sdk (resumable + heartbeat + DataOmObservationEndPart)"]
        SIG["WebhookSignalProvider + Triage Rules + mastra.schedules"]
        CHAN["AgentController.channels (Slack/Telegram/Discord self-hosted)"]
        VOICE["Voz STS Realtime (GeminiLive / OpenAIRealtime + barge-in)"]
        PROTO["MCPServer + acpMain (Zed/JetBrains) + A2A v1.0 (JWS)"]
    end

    subgraph Brain["Brain Stateless & Orquestracao (@uzina/mastra-runtime)"]
        CTRL["AgentController (Modes, Forked/ReadOnly Subagents, Permissions, onBeforeAgentEnd, Gateway)"]
        SUP["Supervisor Agent (agents + delegation + anti-autoaprovacao + enableResultReferences)"]
        DUR["Builder Duravel (createDurableAgent + goal + timeTravel + stopWhen + Speculative Branching)"]
        PROC["Pipeline: UnicodeNorm -> InjectionGuard -> SecretRedact -> ToolOffload -> ToolCallFilter -> StuckTripWire -> TokenLimiter"]
    end

    subgraph Session["Session, Storage Composto & Memoria Duravel"]
        MEM["ObservationalMemory (Extractor + recall + activateAfterIdle) + copyThread + readOnly + mergeWorkingMemory"]
        QMD["QMD Hibrido + @mastra/rag rerank + CodebaseSkeleton (Prompt Cache)"]
        STORE["MastraCompositeStore + @mastra/editor Prompt Blocks (Apache 2.0)"]
        OBS["@mastra/observability (MastraStorageExporter + TokenCostControl + PIIDetector + addFeedback)"]
    end

    subgraph Hands["Hands Descartaveis (Cattle, Not Pets)"]
        WS["Mastra Workspace (AST_EDIT + LSP + sandboxCacheKey + UzinaDockerSandbox / Multi-Repo Worktrees)"]
        BRW["@mastra/agent-browser (Accessibility @e5 + setCookies zero-trust + AVI) + MCPClient"]
        STITCH["@google/stitch-sdk (https://stitch.googleapis.com/mcp -> HTML/Tailwind + PNG + DESIGN.md)"]
        ACP_C["@mastra/acp Client (opencode acp / Claude / Codex / Gemini via Workspace)"]
        PROXY["Zero-Trust Credential Proxy (127.0.0.1 egress -> Vault AES-256-GCM)"]
    end

    subgraph Loop["Ciclo Trace-Driven (Meta-Harness / Self-Harness)"]
        DS["mastra.datasets (falhas via extractTrajectoryFromTrace + durable experiments)"]
        EV["@mastra/evals (createScorer + runEvals CI + compareExperiments A/B + ResponseCache)"]
        OPT["uzina harness audit -> Draft PR validado por A/B sem regressao"]
    end

    UI & SIG & CHAN & VOICE & PROTO --> CTRL
    CTRL --> SUP --> DUR
    DUR --> PROC
    PROC --> WS & BRW & STITCH & ACP_C
    WS & BRW & STITCH & ACP_C --> PROXY
    Brain <--> MEM & QMD & STORE
    Brain --> OBS --> DS --> EV --> OPT
```

### Trilha Sequencial de Execução (Ondas 1 a 4)

```mermaid
flowchart LR
    S43["Slice 43: Builder Parity, Fallback Chain, Gateway & AST_EDIT"] --> S44["Slice 44: Context Offload, LSP, Rerank, OM, copyThread & readOnly"]
    S44 --> S45["Slice 45: HITL Approval, @mastra/mcp, @mastra/ai-sdk, Stitch SDK & AgentBrowser"]
    S45 --> S46["Slice 46: Observability, TokenCostControl, PII, CompositeStore & A/B Evals"]
    S46 --> S47["Slice 47: Credential Proxy, Warm Docker, TimeTravel, stopWhen & Durable"]
    S47 --> S48["Slice 48: Supervisor, Goal, Triage, Prompt Blocks, Schedules & Harness Audit"]
    S48 --> S49["Slice 49: Ecossistema Aberto (@mastra/acp & Channels Self-Hosted)"]
    S49 --> S50["Slice 50: Voz STS Realtime, Multi-Repo, Speculative Branching & A2A v1.0"]
```

| Onda | Slice | Branch Sugerida | GAPs Resolvidos | Pacotes Afetados | Revisões Críticas |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **1** | **Slice 43** | `feat/slice-43-builder-parity-cache` | `GAP-V3-01` .. `04`, `13` (parte) | `@uzina/mastra-runtime` | `readiness` + `test-critic` + `factory-verifier` |
| **1** | **Slice 44** | `feat/slice-44-context-offload-memory-subagents` | `GAP-V3-05` .. `07`, `13` (LSP), `17` (parte) | `@uzina/contracts`, `@uzina/mastra-runtime` | `readiness` + `design` + `test-critic` + `factory-verifier` |
| **2** | **Slice 45** | `feat/slice-45-hitl-tool-approval-mcp-browser` | `GAP-V3-08`, `09`, `14`, `18`, `21` | `@uzina/contracts`, `@uzina/mastra-runtime`, `apps/web`, `apps/cli` | `readiness` + `appsec` + `test-critic` + `browser` + `factory-verifier` |
| **2** | **Slice 46** | `feat/slice-46-observability-trace-driven-evals` | `GAP-V3-10`, `19` (parte) | `@uzina/contracts`, `@uzina/mastra-runtime`, `apps/web`, `scripts` | `readiness` + `test-critic` + `browser` + `factory-verifier` |
| **3** | **Slice 47** | `feat/slice-47-credential-proxy-docker-sandbox-durable` | `GAP-V3-11`, `15` | `@uzina/contracts`, `@uzina/opencode-bridge`, `@uzina/mastra-runtime` | `readiness` + `design` + `appsec` (`pro`) + `test-critic` + `factory-verifier` |
| **3** | **Slice 48** | `feat/slice-48-supervisor-goal-factory-harness-audit` | `GAP-V3-12`, `16` (parte), `19` (parte) | `@uzina/contracts`, `@uzina/mastra-runtime`, `apps/web`, `apps/cli` | `readiness` + `design` + `appsec` + `test-critic` + `factory-verifier` |
| **4** | **Slice 49** | `feat/slice-49-open-factory-acp-channels` | `GAP-V3-16` (ACP & Canais) | `@uzina/contracts`, `@uzina/mastra-runtime`, `apps/web`, `apps/cli` | `readiness` + `design` + `appsec` + `test-critic` + `factory-verifier` |
| **4** | **Slice 50** | `feat/slice-50-realtime-voice-a2a-multirepo-speculative` | `GAP-V3-17` (speculative), `20` | `@uzina/contracts`, `@uzina/db`, `@uzina/mastra-runtime`, `apps/web` | `readiness` + `design` + `appsec` (`pro`) + `test-critic` + `factory-verifier` |

---

## 6. Especificação Detalhada por Vertical Slice (Slices 43 a 50)

---

### Slice 43 — `feat/slice-43-builder-parity-cache`
**Objetivo & GAPs Resolvidos:** Elimina `GAP-V3-01` a `GAP-V3-04` e parte do `GAP-V3-13`. Nivela a proteção e a telemetria do `MastraWorkspaceExecutorAdapter` ao `OpenCodeRunner`, corrige *progressive disclosure* no `ToolSearchProcessor`, ativa `cacheReadTokens` real no FinOps, adiciona **Fallback Chain de Modelos** + **`MastraModelGateway`** + **Prompt Caching por bloco**, **`prepareStep`** e **`AST_EDIT`** (`@ast-grep/napi`), e torna a `WorkingMemory` atômica.

* **Dependências (`save-exact=true`):** instalar `@ast-grep/napi` em `packages/mastra-runtime/package.json` → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos & Schemas:** estender `EngineConfigSchema` em [finops.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/finops.ts) apenas se necessário configurar lista opcional de modelos fallback por papel (ou derivar da prioridade dos provedores ativos no Cofre).
* **Mudanças por Arquivo:**
  * **[MODIFY]** [processors.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/processors.ts)
    * Criar `createUzinaStuckDetectorProcessor(params: { detector: StuckDetector; onThreeStrikeDirective?: ...; onStuckAlert?: ... })` implementando `processOutputStep` e `processToolResult`:
      * Mapeia ações/falhas para `detector.recordTurn(...)`.
      * No 3º strike (`strikeStatus.requiresRootCauseHypothesis`), dispara `abort(strikeStatus.directiveMessage, { retry: true, metadata: { kind: "three_strikes" } })` (*TripWire*).
      * Em `StuckAlert` fatal, notifica `onStuckAlert(alert)` e dispara `abort(alert.reason, { retry: false, metadata: { stuckAlert: alert } })`.
    * Inserir `new UnicodeNormalizer({ stripControlChars: true, preserveEmojis: true })` antes do `PromptInjectionGuardProcessor` em `createUzinaInputProcessors`.
    * Corrigir `ToolSearchProcessor` (`#L780-L792`): separar `splitToolsForProgressiveDisclosure(toolsCatalog)` em `coreTools` (<= 6 ferramentas centrais no prefixo KV-Cache) e `deferredTools` (passadas de fato em `new ToolSearchProcessor({ tools: deferredTools, includeResolvedTools: true, storage: "context", search: { topK: 5, autoLoad: true } })`).
    * Atualizar `createUzinaSkillsCatalogProcessor` para ler `requestContext?.get("controllerMode")` dinamicamente (via `CONTROLLER_MODE_TO_AGENCY_ROLE`), mantendo `params.role` apenas como fallback.
  * **[MODIFY]** [model-resolver.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/model-resolver.ts)
    * Adicionar `resolveFallbackChainForRole(orgId, role)` retornando array `ModelWithRetries[]` (`model`, `maxRetries`, `modelSettings: { timeout: { firstChunkMs, stepMs, totalMs } }`, `providerOptions`) para failover automático em `429`/`5xx`/timeout.
    * Criar `createUzinaVaultModelGateway({ db, masterKey })` estendendo `MastraModelGateway` (`@mastra/core/llm`) com `resolveAuth()` dinâmico via Cofre AES-256-GCM e `pricing` FinOps customizado.
    * Expor helper `buildCacheableSystemInstructions(blocks, providerType)` aplicando `providerOptions` nativo por bloco (`cacheControl: { type: "ephemeral", ttl: "5m" }` para Anthropic, `promptCacheKey`/`promptCacheRetention` para OpenAI, `cachedContent` para Google).
  * **[MODIFY]** [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts)
    * No `MastraWorkspaceExecutorAdapter.runSession` (`#L1125-L1285`):
      * Instanciar `StuckDetector` + `createUzinaStuckDetectorProcessor`.
      * Configurar `inputProcessors` (`UnicodeNormalizer` → `PromptInjectionGuardProcessor` → `SecretRedactionProcessor` → `AgentsMDInjector` → `TokenLimiterProcessor`) e `outputProcessors` (`SecretRedactionProcessor` → `BudgetGuardProcessor` → `UzinaStuckDetectorProcessor`).
      * **Obrigatório (Gotcha #1):** definir `maxProcessorRetries: 3` explicitamente em `new Agent({ ... })`.
      * Configurar `prepareStep` para separar turnos de *tool-calling* do turno final de `structuredOutput` quando `options.outputSchema` estiver presente.
      * Ativar `requireReadBeforeWrite: true`, `writeLockTimeoutMs: 10_000` e `WORKSPACE_TOOLS.FILESYSTEM.AST_EDIT` (`@ast-grep/napi`) em `new Workspace({ tools: ... })`, mantendo `Test Lock` e `toolPolicies` no `beforeToolHook`.
      * Substituir o bloco regex de `structuredOutput` (`#L1246-L1259`) por `structuredOutput: options.outputSchema ? { schema: options.outputSchema, errorStrategy: "fallback" } : undefined` nativo em `agent.generate()`.
      * Extrair `cacheReadTokens` real de `genResult.totalUsage` (suportando `cachedInputTokens` / `cacheReadTokens` / `inputTokenDetails?.cacheReadTokens`) em vez de `0` hardcoded (`#L1280`), e retornar `stuckAlert` real (`#L1274`).
  * **[MODIFY]** [controller.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/controller.ts)
    * Remover `"software_architect"` fixo em `#L381`, registrar `gateways: [createUzinaVaultModelGateway(...)]` no `AgentController` e endurecer `threadLock.acquire` (`#L394-L409`) lançando `THREAD_LOCKED` quando outro `sessionId` detiver o lock dentro do TTL.
  * **[MODIFY]** [memory-runtime.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/memory-runtime.ts)
    * Exportar `mergeUzinaWorkingMemoryScoped`: consulta `await memory.supportsAtomicWorkingMemoryMerge()`; se suportado (`@mastra/pg`), executa `await memory.mergeWorkingMemory(...)`; caso contrário (`LibSQL`), aplica merge transacional controlado validado por `AgencyWorkingMemorySchema`.
* **Testes de Aceitação (`packages/mastra-runtime/src/__tests__/slice43-builder-parity-and-cache.test.ts`):**
  * `test.each` cobrindo: 3-Strikes via `TripWire` + `maxProcessorRetries: 3`, bloqueio de *prompt injection* + controle Unicode, `structuredOutput` Zod nativo + `errorStrategy: "fallback"`, extração real de `cacheReadTokens`, failover no array `ModelWithRetries`, `AST_EDIT` estrutural, `ToolSearchProcessor` com tools diferidas, `SkillsCatalogProcessor` dinâmico e `threadLock` concorrente.
* **DoD:** `pnpm verify` verde, `check-no-ee` = `0`, `test-critic` e `factory-verifier` aprovados.

---

### Slice 44 — `feat/slice-44-context-offload-memory-subagents`
**Objetivo & GAPs Resolvidos:** Resolve `GAP-V3-05` a `GAP-V3-07`, `LSP` (`GAP-V3-13`) e parte do `GAP-V3-17`. Evita truncamento cego (*NanoHarness*), implementa *reference-passing* de resultados grandes (Cursor / NOOA), ativa `LSP` no `Workspace`, refina QMD com `rerank()` opcional (`@mastra/rag`), evolui `ObservationalMemory`, habilita subagentes *forked* com **`memory.copyThread()`** (SQL zero-RAM) + **`readOnly: true`** para blindagem física de auditores, e `onBeforeAgentEnd`.

* **Dependências (`save-exact=true`):** adicionar `@mastra/rag` (para `rerank()` opcional) em `packages/mastra-runtime/package.json` → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos Zod (`@uzina/contracts`):**
  * **[MODIFY]** [finops.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/finops.ts): estender `EngineConfigSchema` e `UpdateEngineConfigSchema` com `toolResultOffloadBytes` (`number().int().min(1024).max(65536).default(4096)`), `toolCallFilterAfterSteps` (`number().int().min(2).max(20).default(4)`), `enableForkedSubagents` (`boolean().default(true)`), `enableQmdRerank` (`boolean().default(false)`).
* **Mudanças por Arquivo:**
  * **[NEW]** `packages/mastra-runtime/src/tool-offload-processor.ts`
    * `createUzinaToolResultOffloadProcessor({ workspaceRoot, maxInlineBytes, knownSecrets })`: em `processToolResult`, redige segredos, grava saídas > `maxInlineBytes` em `<workspaceRoot>/.uzina/scratch/tool-<step>-<sha8>.log` (garantindo `.uzina/scratch/` em `.git/info/exclude` e contenção `assertPathInsideWorkspace`), e devolve `{ offloaded: true, path, totalBytes, head, tail, hint }`.
    * `createUzinaTransientContextFilter(afterSteps)`: instancia `new ToolCallFilter({ filterAfterToolSteps: afterSteps, preserveModelOutput: true })` (transiente em `processLLMRequest`).
  * **[MODIFY]** [processors.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/processors.ts) & [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts)
    * Pluggar `ToolResultOffloadProcessor` e `ToolCallFilter` no pipeline do Builder/Agência.
    * Configurar `maxOutputTokens` por tool e suporte a `lsp` (`mastra_workspace_lsp_inspect`) no `Workspace` para inspeção de diagnósticos/definições em tempo real.
  * **[MODIFY]** [qmd.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/qmd.ts)
    * Quando `enableQmdRerank` estiver ativo e houver modelo/provedor compatível no Cofre, aplicar `rerank()` (`@mastra/rag`) sobre o top-20 da fusão RRF BM25+vetor mantendo isolamento estrito por `projectId`.
  * **[MODIFY]** [memory-runtime.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/memory-runtime.ts)
    * Em `ObservationalMemory` (`#L125-L180`): habilitar `retrieval` (`recall` sob demanda), `activateAfterIdle: "auto"`, `activateOnProviderChange: true`, `observation.extract` (`new Extractor` Zod extraindo decisões arquiteturais, restrições e lições para QMD) e `skillResultRedactor` (`@mastra/memory/hooks`).
    * Exportar `createReadOnlyAuditorMemory(options)` com `options: { readOnly: true, ... }` (bloqueia gravação de mensagens e remove `updateWorkingMemory`) e helper `copyThreadForForkedSubagent` usando `await memory.copyThread({ sourceThreadId, ... })` (`INSERT ... SELECT` em SQL sem carregar histórico em RAM).
  * **[MODIFY]** [controller.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/controller.ts)
    * Remover `"subagent"` de `disableBuiltinTools` (`#L393`) quando `enableForkedSubagents` estiver ativo e registrar:
      * `codebase_scout` (`forked: true`, clonado via `copyThread`, estritamente *read-only*, `allowedWorkspaceTools` só leitura/busca + `query_codebase_symbols`, `maxSteps: 6`, modelo econômico).
      * `security_reviewer` (`forked: false`, contexto limpo independente com `readOnly: true` na memória, postura *Default-FAIL*).
    * Registrar `session.onBeforeAgentEnd` nos modos `build`/`review` exigindo validação de `task_check` antes de encerrar.
* **Testes de Aceitação (`packages/mastra-runtime/src/__tests__/slice44-context-offload-memory-subagents.test.ts`):**
  * `test.each` cobrindo offload > 4KB com redação, bloqueio de traversal no scratch, preservação do histórico sob `ToolCallFilter`, `rerank()` com fallback graceful se offline, `copyThread()` em PGlite/LibSQL, memória `readOnly: true` impedindo mutação de `WorkingMemory`, `codebase_scout` bloqueado de escrita e `onBeforeAgentEnd`.
* **DoD:** `pnpm verify`, `test-critic`, `egm-design` e `factory-verifier` aprovados.

---

### Slice 45 — `feat/slice-45-hitl-tool-approval-mcp-browser`
**Objetivo & GAPs Resolvidos:** Resolve `GAP-V3-08`, `GAP-V3-09`, `GAP-V3-14`, `GAP-V3-18` e `GAP-V3-21`. Conecta `toolPolicies: "ask"` à suspensão/aprovação real (Caixa de Decisões + Web Push); integra `@mastra/mcp` (`MCPClient` + `MCPServer` *read-only* opcional sem `fga`); moderniza a borda SSE Next.js com **`@mastra/ai-sdk`**; e fecha o ciclo completo **Design (`@google/stitch-sdk` / `DESIGN.md`) → Preview (`/app/studio`) → Build (`stitch-loop`) → Verificação Visual (`@mastra/agent-browser` comparando a implementação viva contra o screenshot aprovado do Stitch)**.

* **Dependências (`save-exact=true`):** instalar `@mastra/mcp`, `@mastra/agent-browser`, `@mastra/ai-sdk` e `@google/stitch-sdk` (Apache 2.0) em `packages/mastra-runtime/package.json` / `apps/web/package.json` → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos Zod & DB (`@uzina/contracts`, `@uzina/db`):**
  * **[NEW]** `packages/contracts/src/mcp-config.ts`: `McpServerConfigSchema` (`id`, `projectId`, `name`, `transport: "streamable_http" | "stdio"`, `url`, `command`, `args`, `encryptedAuthHeader`, `allowedHosts`, `requireToolApproval: z.boolean().default(true)`, `enabled`, `allowedRoles`).
  * **[MODIFY]** [enums.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/enums.ts) & [decisions.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/decisions.ts): adicionar `"tool_call_approval"` em `DecisionTypeSchema` + payload sanitizado (`toolCallId`, `toolName`, `category`, `sanitizedArgsSummary`, `sessionId`, `runId`).
  * **[MODIFY]** [providers.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/providers.ts): adicionar provedor/preset `google_stitch` (`STITCH_API_KEY` no Cofre AES-256-GCM).
  * **[MODIFY]** [prototypes.ts (contracts)](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/prototypes.ts): adicionar `StitchGenerateScreenRequestSchema` (`device: "DESKTOP" | "MOBILE" | "TABLET"`, `model: "GEMINI_3_PRO" | "GEMINI_3_FLASH"`, `variantsCount: 1..3`), `StitchEditScreenRequestSchema`, `StitchDesignSystemSyncSchema` (incluindo extração por URL brownfield validada anti-SSRF) e `screenshotUrl` autenticado.
  * **[MODIFY]** `@uzina/db`: tabela `mcp_servers` (multi-tenant `organizationId`/`projectId`, `encryptedAuthHeader` AES-256-GCM) + migração Drizzle (PGlite + Postgres).
* **Mudanças por Arquivo — Sub-bloco 45.1 (HITL Approval, `@mastra/mcp` & `@mastra/ai-sdk`):**
  * **[NEW]** `packages/mastra-runtime/src/mcp-gateway.ts`
    * `createProjectMcpClientScoped`: `new MCPClient({ id, servers, timeout: 15_000, allowedHosts, inheritDefaultEnv: false, forwardInstructions: false, requireToolApproval: true })`, validando URLs anti-SSRF e expondo tools via `ToolSearchProcessor`.
    * `createUzinaMcpServer` *(Apache 2.0 puro, **sem `fga`**)*: autenticado via Better Auth / token de projeto, expondo tools *read-only* (`search_qmd_memories`, `read_project_deliverables`, `read_deliverable_evidence_and_diff`).
  * **[MODIFY]** [controller.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/controller.ts) & [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts)
    * Configurar `toolCategoryResolver` (`read | edit | execute | mcp | other`), `session.permissions` e `browser: () => new AgentBrowser({ headless: true, scope: "thread", recording: ... })`.
    * Substituir o erro imediato em `policyAction === "ask"` ([L995-L1012](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts#L995-L1012)) por suspensão nativa (`requireApproval` / `suspend()`), emitindo decisão `"tool_call_approval"` + Web Push (Slice 38) e retomando via `session.respondToToolApproval(...)`.
  * **[MODIFY]** [route.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/app/api/agency/chat/stream/route.ts) & UI do Chat/Agência
    * Adotar `@mastra/ai-sdk` (`handleChatStream`, `resumable: true`, `withSseHeartbeat(15000)`) com reconexão automática após queda de rede/mobile, renderizando partes nativas `data-tool-call-approval` (botão inline de aprovação/recusa), `data-tool-agent-step`, `DataOmObservationEndPart` (badge sutil *"Memória observacional atualizada"*) e `stream.objectStream` para preview progressivo de artefatos estruturados.
  * **[MODIFY]** [resolve/route.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/app/api/decisions/%5Bid%5D/resolve/route.ts) + `/api/projects/[id]/mcp` e UI de configuração MCP.
* **Mudanças por Arquivo — Sub-bloco 45.2 (Estúdio Visual v3 com `@google/stitch-sdk` & QA Visual com `@mastra/agent-browser`):**
  * **[MODIFY]** [prototypes.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/prototypes.ts)
    * Substituir o `runStitchMcpStdio` legado (`#L338-L423`) pelo cliente oficial `@google/stitch-sdk` (`new StitchToolClient({ apiKey, baseUrl: "https://stitch.googleapis.com/mcp", timeout: 300_000 })`) alimentado pelo Cofre AES-256-GCM (`google_stitch`), mantendo fallback resiliente para `generateVisualPrototypeHtmlWithLlm` (`source: "llm_fallback"`) quando sem chave, offline ou `429` (Gotcha #11).
    * Salvar HTML sanitizado (`sanitizePrototypeHtml`) + screenshot PNG (`screen.getImage()`) em `${UZINA_DATA_DIR}/uploads/prototypes/` (servido exclusivamente via rota autenticada `/api/prototypes/[id]/image`, nunca em `apps/web/public/`) e sincronizar bidirecionalmente `.uzina/DESIGN.md` + W3C DTCG.
  * **[MODIFY]** [role-specialized-tools.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/tools/role-specialized-tools.ts): expor ao `ux_designer` 4 tools Zod (`stitch_generate_screen`, `stitch_generate_variants`, `stitch_edit_screen`, `stitch_sync_design_system`).
  * **[NEW]** `packages/skills/stitch-prototyping-loop/SKILL.md` *(autoral Apache 2.0 + registrada no `skills-lock.json` com SHA-256)*: orienta `ux_designer` e `tech_lead` a traduzir `.uzina/prototypes/<id>/{index.html,preview.png,tokens.json}` + `.uzina/DESIGN.md` em componentes React/Tailwind reais sem *AI slop*.
  * **[MODIFY]** [stitch/route.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/app/api/projects/%5Bid%5D/prototypes/stitch/route.ts), [stitch-prototypes-panel.tsx](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/components/stitch-prototypes-panel.tsx), [visual-studio-workspace.tsx](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/components/visual-studio-workspace.tsx) & [providers/test/route.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/web/src/app/api/providers/test/route.ts): suporte a gerar telas Desktop/Mobile/Tablet, escolher entre 2–3 variantes lado a lado, iterar com feedback (`edit-screens`), exibir screenshot real + `<iframe sandbox="">` e ping da credencial `google_stitch` em `/api/providers/test`.
  * **[MODIFY]** [two-stage-verifier.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/stages/two-stage-verifier.ts) & [visual-a11y-verify.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/stages/visual-a11y-verify.ts)
    * Integrar `AgentBrowser` (`browser_snapshot` Accessibility `@e5`, `browser.setCookies()` fora do LLM, captura de vídeo Motion-JPEG AVI anexada ao `EvidencePack`) + suporte opcional a Playwright MCP via `MCPClient` no Stage 2 para comparar a tela renderizada viva contra o `preview.png` aprovado do Stitch antes de converter critérios *Default-FAIL* para `true`.
  * **[MODIFY]** [cli.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/cli/src/cli.ts): detecção opcional informativa no `uzina doctor` das CLIs locais `@google/stitch` (`stitch status`) e `@google/design.md` (sem torná-las obrigatórias para backend/VPS).
* **Testes de Aceitação:**
  * `packages/mastra-runtime/src/__tests__/slice45-hitl-approval-mcp-browser.test.ts` + teste da borda `@mastra/ai-sdk` cobrindo suspensão/retomada de `tool_call_approval`, reconexão `resumable: true` + `DataOmObservationEndPart`, CRUD/anti-IDOR/anti-SSRF de `mcp_servers`, `forwardInstructions: false` + `inheritDefaultEnv: false` no `MCPClient`, e `AgentBrowser.setCookies()` isolado do histórico do LLM.
  * `packages/mastra-runtime/src/__tests__/slice45-stitch-sdk-and-studio.test.ts` cobrindo mock do `StitchToolClient`, geração + variantes + edição, sanitização XSS de `screen.getHtml()`, gravação do PNG fora de `public/`, fallback automático em `429`/sem chave para `generateVisualPrototypeHtmlWithLlm` e validação anti-SSRF na extração por URL.
* **DoD:** `pnpm verify`, `pnpm test:e2e`, `appsec-auditor`, `test-critic`, `browser` QA e `factory-verifier` aprovados.

---

### Slice 46 — `feat/slice-46-observability-trace-driven-evals`
**Objetivo & GAPs Resolvidos:** Resolve `GAP-V3-10` e parte do `GAP-V3-19`. Ativa observabilidade estruturada (`@mastra/observability`), controle nativo de orçamento deslizante (`TokenCostControl`), proteção contra PII/vazamento de prompt (`PIIDetector` + `SystemPromptScrubber` + `BatchPartsProcessor`), suporte opcional a **`MastraCompositeStore`** (isolando telemetria pesada), cache opcional de replays (`ResponseCache`) e ciclo completo **Traces → `addFeedback` → `mastra.datasets` (`durable: true` + `compareExperiments`) → `runEvals`**.

* **Dependências (`save-exact=true`):** instalar `@mastra/observability` e `@mastra/evals` em `packages/mastra-runtime/package.json` → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos Zod (`@uzina/contracts`):**
  * **[MODIFY]** [agent-evals.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/agent-evals.ts): schemas `TraceSummaryResponseSchema`, `DatasetRegressionReportSchema` e `ExperimentComparisonSummarySchema`.
* **Mudanças por Arquivo:**
  * **[MODIFY]** [storage.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/storage.ts)
    * Adicionar suporte opcional a **`MastraCompositeStore`** (`@mastra/core/storage`): quando `MASTRA_TELEMETRY_DATABASE_URL` estiver configurada, roteia os domínios pesados (`observability`, `datasets`, `experiments`) para o banco secundário mantendo `memory`, `workflows` e `threadState` no banco principal (mantendo store único quando a variável não estiver setada).
  * **[MODIFY]** [service.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/service.ts)
    * Registrar `observability` em `new Mastra({ ... })` (`#L378-L386`) com `retainStorageExporterOnPlatform: true` (Gotcha #2), `MastraStorageExporter({ strategy: "auto" })` e `SensitiveDataFilter` completo.
    * Correlacionar `traceId` em `execution_events` (observando Gotcha #9 via `onFinish`/spans quando `structuredOutput` estiver ativo) e chamar `mastra.observability.addFeedback({ traceId, feedback })` em `resolveDecision` (`score: 1` / `0.5` / `0`).
  * **[MODIFY]** [processors.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/processors.ts)
    * Adicionar `TokenCostControl` (janelas `1h/24h/7d/30d` por organização/projeto usando o storage de observabilidade), `PIIDetector` (LGPD em input/output), `SystemPromptScrubber` + `BatchPartsProcessor` (`bufferSize: 200` na saída para `/exec` e chat externo) e `ResponseCache` opcional para replays determinísticos em CI.
  * **[NEW]** `packages/mastra-runtime/src/evals/trace-dataset-bridge.ts`
    * `captureFailureTraceToDatasetScoped`: converte `StuckAlert`, reprovações do `Two-Stage Verifier` e rejeições HITL via `extractTrajectoryFromTrace(spans)` + sanitização estrita de segredos/PII → `mastra.datasets`.
  * **[MODIFY]** [trajectory-evals.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/evals/trajectory-evals.ts) & `scripts/audit-agent-trajectories.mjs`
    * Empacotar os 7 gates em `createScorer({ id: "uzina-trajectory-gates", type: "trajectory" })` (`@mastra/core/evals`) + `runEvals({ target, data, scorers, gates })` + suporte a **`dataset.startExperiment({ durable: true })`** e **`mastra.datasets.compareExperiments({ experimentIds, baselineId })`**.
  * **[NEW/MODIFY]** `apps/web/src/app/api/finops/traces/summary/route.ts` & painel `/app/finops` (exibindo regressões de trajetória, feedback e comparativo de experimentos).
* **Testes de Aceitação:** `packages/mastra-runtime/src/__tests__/slice46-observability-datasets-evals.test.ts` validando `MastraCompositeStore` com 2 backends, `SensitiveDataFilter`, `PIIDetector`/`SystemPromptScrubber`, `TokenCostControl`, `addFeedback`, captura para dataset, `compareExperiments` e reprovação de regressão no `runEvals()`.
* **DoD:** `pnpm verify`, `audit-agent-trajectories`, `test-critic`, `browser` QA e `factory-verifier` aprovados.

---

### Slice 47 — `feat/slice-47-credential-proxy-docker-sandbox-durable`
**Objetivo & GAPs Resolvidos:** Resolve `GAP-V3-11` e `GAP-V3-15`. Implementa *Zero-Trust Credential Proxy* no egresso, unifica `DockerExecutionWorkspace` dentro do `Workspace` com *warm reuse* (`sandboxCacheKey`) e `createDockerRepoTemplate` (Docker Build Secrets), ativa `createDurableAgent` opt-in, adiciona **`run.timeTravel()`** + **`restartAllActiveWorkflowRuns()`** + **`MastraNonRetryableError`**, e adota **`createStep(agent)`**, **`eagerToolExecution: true`** e **`stopWhen`** defensivo nos loops.

* **Contratos Zod (`@uzina/contracts`):**
  * **[MODIFY]** [finops.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/contracts/src/finops.ts): adicionar `durableBuilderEnabled: z.boolean().default(false)` e `localSandboxIsolation: z.enum(["none", "auto", "bwrap", "seatbelt"]).default("auto")` em `EngineConfigSchema`.
* **Mudanças por Arquivo:**
  * **[NEW]** `packages/opencode-bridge/src/credential-proxy.ts`
    * `EgressCredentialProxy`: servidor HTTP efêmero `127.0.0.1:0` com `sessionDummyToken` (32 bytes), allowlist anti-SSRF de provedores LLM, injeção do segredo do Cofre AES-256-GCM **apenas no egresso** e limpeza garantida em `close()` no `finally`.
  * **[MODIFY]** [transport.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/transport.ts) (`#L345-L385`) & [runner.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/opencode-bridge/src/runner.ts) (`#L191-L219`)
    * No modo `embedded`, apontar `providerOptions.baseURL` para `proxy.url` e enviar apenas `proxy.dummyToken` ao processo filho OpenCode.
  * **[NEW]** `packages/mastra-runtime/src/docker-workspace-sandbox.ts`
    * `UzinaDockerSandbox` implementando `WorkspaceSandbox` sobre nosso `DockerExecutionWorkspace` endurecido (`--cap-drop ALL`, `--read-only`, non-root, `network=none`, `docker-socket-proxy`), com `sandbox.snapshot()` e suporte opcional a `createDockerRepoTemplate` (Docker Build Secrets — zero vazamento em layers) + `LocalSandbox({ isolation: LocalSandbox.detectIsolation() })` (`bwrap`/`seatbelt`).
  * **[MODIFY]** [workspace-adapter.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workspace-adapter.ts), [deliverable-lifecycle.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workflows/deliverable-lifecycle.ts) & [service.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/service.ts)
    * Remover fallback forçado de Docker (`#L884-L889`) e configurar `sandboxCacheKey: ({ requestContext }) => requestContext.get("deliverableId")` (limpando via `workspace.clearSandboxCache(deliverableId)` no finalize).
    * Envolver o agente Builder em `createDurableAgent({ agent, storageVersion: 2, shouldPersistSnapshot: true })` quando `durableBuilderEnabled` estiver ativo, com `observe(runId, { offset })` e `mastra.recoverAllDurableAgents()` no boot.
    * Integrar `run.timeTravel({ step, resumeData })` no fluxo **"Pedir ajuste"** em `resolveDecision` (evitando reexecutar Discovery/Arquitetura), `mastra.restartAllActiveWorkflowRuns()` para recovery de crashes, `MastraNonRetryableError` para erros permanentes, além de `createStep(agent)` + `eagerToolExecution: true` + predicados `stopWhen` protegidos por `try/catch` (Gotcha #8).
* **Testes de Aceitação:**
  * `packages/opencode-bridge/src/__tests__/slice47-credential-proxy.test.ts` (injeção no egresso, rejeição de token dummy, anti-SSRF, ausência de chave real no subprocesso).
  * `packages/mastra-runtime/src/__tests__/slice47-docker-sandbox-durable.test.ts` (`UzinaDockerSandbox` + `sandboxCacheKey`, `run.timeTravel()` pulando steps anteriores, `WORKFLOW_TIME_TRAVEL_ALREADY_CLAIMED`, `stopWhen` seguro e retomada `createDurableAgent`).
* **DoD:** `pnpm verify`, `appsec-auditor` (`Model: "pro"` obrigatório), `test-critic`, `egm-design` e `factory-verifier` aprovados.

---

### Slice 48 — `feat/slice-48-supervisor-goal-factory-harness-audit`
**Objetivo & GAPs Resolvidos:** Resolve `GAP-V3-12`, parte do `GAP-V3-16` e parte do `GAP-V3-19`. Moderniza a orquestração com Supervisor nativo e `goal` do Mastra, aplica trava dura de **anti-autoaprovação estrutural** (Builder nunca aprova próprio PR), adota `WebhookSignalProvider` / `TaskSignalProvider` com **Triage Rules Engine declarativo**, `mastra.schedules` (cron nativo persistido), `Mastra({ backgroundTasks })`, versionamento programático de **Prompt Blocks (`@mastra/editor` Apache 2.0)** e **`uzina harness audit`** validado estatisticamente por **`compareExperiments()`** (*Meta-Harness* / *Self-Harness*).

* **Dependências (`save-exact=true`):** instalar `@mastra/editor` *(estritamente o runtime Apache 2.0 — **PROIBIDO** `@mastra/editor/ee`)* em `packages/mastra-runtime/package.json` → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos Zod (`@uzina/contracts`):**
  * **[NEW]** `packages/contracts/src/factory-signals.ts`: `FactoryWebhookSignalSchema` (HMAC + anti-replay), `TriageRuleSchema` (regras declarativas de triagem automática: autor confiável/rótulo/severidade → `auto_plan | needs_clarification | reject`), `ScheduledMaintenanceConfigSchema` e `HarnessAuditReportSchema`.
* **Mudanças por Arquivo:**
  * **[NEW]** `packages/mastra-runtime/src/supervisor-agency.ts`
    * `createUzinaAgencySupervisor`: `new Agent({ agents: { discovery, architect, ux, builder, verifier }, defaultOptions: { delegation: { onDelegationStart, onDelegationComplete, hookErrorStrategy: "throw", includeSubAgentToolResultsInModelContext: false, enableResultReferences: true } } })` com validação de `SymbolLockManager`, handoffs imutáveis e **trava estrutural anti-autoaprovação** (impede qualquer sessão/papel Builder de invocar tools de aprovação ou emitir parecer de PR Review).
  * **[NEW]** `packages/mastra-runtime/src/prompt-blocks.ts`
    * Integra `new MastraEditor({ source: "db" })` (`@mastra/editor`, **zero `/ee`**) para armazenar e promover *Prompt Blocks* (`draft` → `published`) dos playbooks por papel no banco com rollback instantâneo e interpolação controlada via `RequestContext`.
  * **[MODIFY]** [deliverable-lifecycle.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workflows/deliverable-lifecycle.ts) & [service.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/service.ts)
    * Adotar `goal` (`setObjective` + scorer `Two-Stage Verifier` *Default-FAIL* + `maxRuns: 3`) no ciclo Builder ↔ Verifier + reforço da trava anti-autoaprovação no `Two-Stage Verifier`.
    * Habilitar `Mastra({ backgroundTasks: { enabled: true, backpressure: "queue", notifyAgentOnFinish: true }, ... })` integrando/simplificando [background-tasks.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/background-tasks.ts) para scans SAST/DAST/PBT com disposição `deferred`.
    * Configurar `mastra.schedules` + `mastra.startWorkers()` para rotinas recorrentes no próprio banco: `entropy` semanal (`uzina doctor --entropy`), `harness audit` e varreduras AppSec periódicas.
  * **[NEW]** `packages/mastra-runtime/src/factory-signals.ts` & `apps/web/src/app/api/webhooks/factory/route.ts`
    * Implementa `WebhookSignalProvider` + `TaskSignalProvider` (`@mastra/core/signals`) + avaliador `evaluateTriageRules()` sobre eventos GitHub/CI assinados com HMAC-SHA256 (`timingSafeEqual` + anti-replay), roteando para `session.queueSignal(...)`, criação de rascunho ou avanço automático a `stage_plan` conforme regras declarativas.
  * **[NEW]** `packages/mastra-runtime/src/evals/harness-optimizer.ts` & **[MODIFY]** [cli.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/cli/src/cli.ts)
    * Comando **`uzina harness audit [--project <id>] [--apply-draft-pr]`**: exporta traços brutos redigidos do dataset, propõe patch mínimo em skill/Prompt Block/processor, executa experimento durável em worktree isolado e valida estatisticamente via **`mastra.datasets.compareExperiments({ experimentIds, baselineId })`** + `runEvals()` + `pnpm verify` — descartando qualquer candidato com regressão.
* **Testes de Aceitação:** `packages/mastra-runtime/src/__tests__/slice48-supervisor-factory-harness-audit.test.ts` (Supervisor delegation hooks + anti-autoaprovação, `MastraEditor` Prompt Blocks `draft`/`published` sem `/ee`, `evaluateTriageRules()`, `WebhookSignalProvider` HMAC `401`/replay/ok, `mastra.schedules`, `backgroundTasks` `deferred` e `harness-optimizer` usando `compareExperiments` para rejeitar patch regressivo).
* **DoD:** `pnpm verify`, `pnpm test:e2e`, `appsec-auditor` (HMAC webhook), `test-critic`, `egm-design` e `factory-verifier` aprovados.

---

### Slice 49 — `feat/slice-49-open-factory-acp-channels`
**Objetivo & GAPs Resolvidos:** Resolve o restante do `GAP-V3-16`. Transforma o Uzina Studio em uma fábrica de software aberta e interoperável via **Agent Client Protocol (ACP)** nos dois sentidos (Cliente delegando para `opencode acp` / Claude Code / Codex / Gemini CLI dentro do nosso `Workspace`, e Servidor expondo a Uzina para IDEs como Zed, JetBrains e Neovim) e **Canais Self-Hosted** (`AgentController.channels`) para Slack/Telegram/Discord/Teams.

* **Dependências (`save-exact=true`):** instalar `@mastra/acp` e `@mastra/code-sdk` em `packages/mastra-runtime/package.json` (e conectores de canal escolhidos sob demanda, ex.: `@mastra/slack` / `@mastra/telegram`) → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos Zod (`@uzina/contracts`):**
  * **[NEW]** `packages/contracts/src/acp-channels.ts`: `AcpRunnerProfileSchema` (allowlist estrita de binários permitidos `["opencode", "claude", "codex", "gemini", "cline"]`, `args`, `timeoutMs`, `requirePermissionBridge`), `ChannelBindingSchema` (`platform: "slack" | "telegram" | "discord" | "teams"`, `projectId`, `encryptedBotToken`, `encryptedSigningSecret`, `allowedExternalChannelIds`, `enabled`).
* **Mudanças por Arquivo:**
  * **[NEW]** `packages/mastra-runtime/src/acp-bridge.ts`
    * `createUzinaAcpAgent`: instancia `new AcpAgent({ id, command, args, cwd: workspaceRoot, workspace, onPermissionRequest, persistSession: true })` e `createACPTool(...)`, validando o comando contra allowlist estrita (sem `shell: true`), roteando toda leitura/escrita pelo nosso `Workspace` (preservando `Test Lock` + `toolPolicies`) e conectando `onPermissionRequest` à Caixa de Decisões HITL.
  * **[MODIFY]** [cli.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/apps/cli/src/cli.ts)
    * Adicionar subcomando **`uzina acp [--project <id>]`** usando `acpMain` (`@mastra/code-sdk/acp/index`) + `bootLocalAgentController` (emprestando o storage único PGlite/Postgres sem violar a regra de processo único) para expor a Uzina via JSON-RPC stdio para **Zed, JetBrains e Neovim**, com `/skill/<name>`, modos e `thought_level`.
  * **[NEW]** `packages/mastra-runtime/src/channels-bridge.ts` & `apps/web/src/app/api/agent-controllers/[id]/channels/[platform]/webhook/route.ts`
    * Configura `AgentController.channels` (`adapters`, `resolveResourceId`, `resolveSession`, `onStaleToolApproval`) lendo tokens/secrets exclusivamente do Cofre AES-256-GCM e validando assinaturas nativas de cada plataforma + allowlist de canais autorizados.
* **Testes de Aceitação (`packages/mastra-runtime/src/__tests__/slice49-acp-channels.test.ts`):**
  * `test.each` cobrindo: rejeição de binário fora da allowlist ACP, contenção de escrita via `Workspace` no `AcpAgent`, `onPermissionRequest` bloqueando até aprovação, inicialização do `uzina acp` sem duplicar lock do PGlite, e validação de assinatura/allowlist no webhook de canal self-hosted.
* **DoD:** `pnpm verify`, `pnpm test:e2e`, `appsec-auditor` (execução de subprocessos ACP + assinaturas de webhooks), `test-critic`, `egm-design`, `egm-codebase-details` e `factory-verifier` aprovados.

---

### Slice 50 — `feat/slice-50-realtime-voice-a2a-multirepo-speculative`
**Objetivo & GAPs Resolvidos:** Resolve `GAP-V3-20` e completa `GAP-V3-17`. Entrega as 4 capacidades avançadas de fronteira da Rodada 3: **Voz Speech-to-Speech Realtime** (evolução do Slice 37 com *barge-in* e *tool calling* ao vivo), **Multi-Repo Worktrees** coordenados num mesmo entregável, **Speculative Branching** paralelo via `memory.copyThread()` e **Interoperabilidade A2A v1.0** com Agent Cards assinados por JWS.

* **Dependências (`save-exact=true`):** instalar `@mastra/voice-google-gemini-live` e/ou `@mastra/voice-openai-realtime` (e opcionalmente `@mastra/livekit`) em `packages/mastra-runtime/package.json` → `node scripts/check-no-ee.mjs` = `0`.
* **Contratos Zod & DB (`@uzina/contracts`, `@uzina/db`):**
  * **[NEW]** `packages/contracts/src/advanced-factory.ts`:
    * `RealtimeVoiceSessionConfigSchema` (`provider: "google_live" | "openai_realtime"`, `enableBargeIn: z.boolean().default(true)`, `fallbackToTurnVoice: z.boolean().default(true)`);
    * `MultiRepoProjectBindingSchema` (`projectId`, `repositories: Array<{ id, name, role: "backend" | "frontend" | "infra" | "shared", repoPathOrUrl, baseBranch }>`);
    * `SpeculativeBranchRunSchema` (`deliverableId`, `candidateCount: z.literal(2)`, `selectionPolicy: "verifier_score_then_tokens"`);
    * `A2AAgentPeerConfigSchema` (`id`, `name`, `url` validada anti-SSRF, `verifyAgentCard: z.literal(true)`, `allowedHosts`, `timeoutMs`).
  * **[MODIFY]** `@uzina/db`: tabela `project_repositories` (multi-tenant `organizationId`/`projectId`, papéis e paths validados) + migração Drizzle (PGlite + Postgres).
* **Mudanças por Arquivo:**
  * **[NEW]** `packages/mastra-runtime/src/realtime-voice.ts` & rota `/api/voice/realtime/session`
    * Implementa `CompositeVoice` + `GeminiLiveVoice` / `OpenAIRealtimeVoice` usando resolver dinâmico `voice: ({ requestContext }) => ...` (WebSocket isolado por sessão, credenciais lidas exclusivamente do Cofre AES-256-GCM em memória), com eventos `speaker`, `writing`, `tool-call-start/result`, `interrupt` (*barge-in*) e fallback transparente para o fluxo STT/TTS do Slice 37 se a rede/dispositivo não sustentar STS contínuo.
  * **[NEW]** `packages/mastra-runtime/src/multirepo-orchestrator.ts` & **[MODIFY]** [deliverable-lifecycle.ts](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/packages/mastra-runtime/src/workflows/deliverable-lifecycle.ts)
    * Coordena múltiplos Git worktrees sincronizados por entregável (ex.: `backend` + `frontend` + `infra`), aplicando `assertPathInsideWorkspace` e `SymbolLockManager` por repositório e abrindo PRs linkados com identificador comum da entrega.
  * **[NEW]** `packages/mastra-runtime/src/speculative-branching.ts`
    * Para entregáveis marcados como *high-risk*, bifurca a thread atual via `memory.copyThread()` em 2 worktrees/estratégias paralelas (ex.: 2 planos do Arquiteto), avalia ambas pelo `Two-Stage Verifier` + `runEvals()`, promove a vencedora e remove automaticamente o worktree/branch perdedor.
  * **[NEW]** `packages/mastra-runtime/src/a2a-bridge.ts` & rotas `apps/web/src/app/api/.well-known/[agentId]/agent-card.json/route.ts` e `apps/web/src/app/api/a2a/[agentId]/route.ts`
    * Expõe Agent Cards assinados com JWS (`server.a2a.agentCardSigning`) e consome agentes externos via `new A2AAgent({ url, protocolVersion: "1.0", verifyAgentCard: true })`, persistindo o estado de cada tarefa A2A em `execution_events` para contornar o task store *in-memory* (Gotcha #10) e exigindo allowlist anti-SSRF + RBAC Better Auth.
* **Testes de Aceitação (`packages/mastra-runtime/src/__tests__/slice50-realtime-voice-a2a-multirepo-speculative.test.ts`):**
  * `test.each` cobrindo: isolamento de sessão `getVoice({ requestContext })` + fallback para Slice 37, coordenação Multi-Repo sem vazamento de path entre repositórios, *Speculative Branching* promovendo candidato vencedor e limpando o perdedor via `copyThread()`, verificação de assinatura JWS + anti-SSRF no `A2AAgent` e persistência em `execution_events`.
* **DoD:** `pnpm verify`, `pnpm test:e2e`, `appsec-auditor` (`Model: "pro"` obrigatório por WebSockets STS, JWS/SSRF em A2A e Multi-Repo), `test-critic`, `egm-design`, `egm-codebase-details` e `factory-verifier` aprovados.

---

## 7. Plano de Verificação Global & Governança por Slice

Em cada um dos Slices 43–50:

1. **Conformidade Apache 2.0 (obrigatória após qualquer alteração em dependências/imports):**
   ```bash
   node scripts/check-no-ee.mjs
   ```
2. **Loop Cirúrgico TDD (RED → GREEN → REFACTOR):**
   ```bash
   pnpm --filter @uzina/contracts typecheck && pnpm --filter @uzina/contracts test
   pnpm --filter @uzina/opencode-bridge typecheck && pnpm --filter @uzina/opencode-bridge test
   pnpm --filter @uzina/mastra-runtime typecheck && pnpm --filter @uzina/mastra-runtime test -- slice4X
   ```
3. **Suite Completa de Fechamento:**
   ```bash
   pnpm verify
   pnpm test:e2e
   ```
   - `pnpm verify` executa `check-no-ee` + `typecheck` + `lint` + `build` + `audit-tests` + `audit-agent-trajectories` + toda a suíte unitária/PGlite.
4. **Ordem Econômica de Revisores:**
   - `test-critic` (`Model: "flash"`) + `appsec-auditor` (`Model: "flash"` ou `"pro"` nos Slices 45, 47, 48, 49 e 50) → correções → `pnpm verify` → `factory-verifier` (`Model: "inherit"`) 1x no fechamento → QA no `browser` (`Model: "flash"`) nas rotas/cards alterados.
5. **Atualização de Controle de Fases:**
   - Criar `docs/slices/slice-4X-<slug>.md` (ou `slice-50-...`) e atualizar `.uzina/slices-checklist.md`, `docs/status/ROADMAP_STATUS.md` e `docs/status/PROGRESS_LOG.md`. Recomendar `/compact` ou nova conversa ao concluir cada slice.

---

## 8. Decisões Aprovadas & Estratégia Econômica de Execução

Decisões aprovadas pelo usuário para execução imediata:
1. **Agrupamento em Ondas (1B):** Wave 1 agrupa **Slices 43 + 44** (paridade Builder + contexto/memória); Wave 2 agrupa **Slice 45** (HITL + `@mastra/mcp` + Stitch + UI Stream/Browser QA); Wave 3 executa **Slice 46**; Wave 4 executa **Slice 47**; Wave 5 executa **Slices 48 + 49**; Wave 6 executa **Slice 50**.
2. **Escopo `@mastra/mcp` (2A — Slice 45):** `MCPClient` completo + `MCPServer` *read-only* autenticado via Better Auth.
3. **Sandbox Docker (3A — Slice 47):** Adapter `UzinaDockerSandbox` + `createDockerRepoTemplate` opcional para repositórios grandes.
4. **Protocolo Econômico de Testes (4A — "2 Lotes"):** durante o desenvolvimento da onda, executar apenas `typecheck` dos pacotes alterados + `vitest run <arquivo-da-onda> --reporter=dot`; rodar `node scripts/check-no-ee.mjs && pnpm verify` uma única vez ao final da onda após `test-critic` e atualização de docs.
5. **Revisores Seletivos (5A):** `appsec-auditor` e `browser` QA apenas em ondas com auth/cripto/webhooks/UI; em ondas puramente backend (como Wave 1), rodar `test-critic` (`flash`) + `factory-verifier` (`inherit`) uma única vez no encerramento.

---

## 9. Rastreabilidade das 4 Rodadas de Pesquisa (Mapa Rápido)

| Rodada | Foco da Investigação | Principais Achados Incorporados | Onde Entrou no Plano |
| :---: | :--- | :--- | :--- |
| **Rodada 1** | Teses 2024–2026 (Anthropic, OpenAI, DeepMind, *Meta-Harness*, *NanoHarness*, *Zero-Trust*) + Núcleo Mastra `1.85.0` | `StuckDetector` via `TripWire`, `ToolResultOffload` + `ToolCallFilter`, `ObservationalMemory` (`Extractor`/`recall`), `mergeWorkingMemory()`, subagentes `forked`, `requireApproval` + `@mastra/mcp`, `@mastra/observability` + `@mastra/evals` + `mastra.datasets`, *Credential Proxy*, `createDurableAgent`, Supervisor `agents` + `goal`, `uzina harness audit`. | **Slices 43–48** |
| **Rodada 2** | Recursos avançados do `@mastra/core` e `@mastra/factory` / `code-sdk` / `acp` / `agent-browser` | `ModelWithRetries`, `MastraModelGateway`, Prompt Caching por bloco, `prepareStep`, `AST_EDIT` (`@ast-grep/napi`), `LSP`, `rerank()`, `@mastra/agent-browser` (`@e5` + `setCookies()` + AVI), `TokenCostControl`, `PIIDetector`/`SystemPromptScrubber`, `ResponseCache`, `run.timeTravel()`, `restartAllActiveWorkflowRuns()`, `sandboxCacheKey` + `createDockerRepoTemplate`, `WebhookSignalProvider`, `mastra.schedules`, `backgroundTasks`, `@mastra/acp` + `acpMain` + `AgentController.channels`. | **Slices 43–49** |
| **Rodada 3** | Site/changelog 2026, comunidade/GitHub *Mastra Factory / Shipyard* e APIs restantes do MCP `mastra-docs` | `memory.copyThread()` + `readOnly: true` (**Slice 44**); `@mastra/ai-sdk` resumível + `withSseHeartbeat` + `DataOmObservationEndPart` + `stream.objectStream` (**Slice 45**); `MastraCompositeStore` + experimentos `durable: true` + `compareExperiments` (**Slices 46 & 48**); `createStep(agent)` + `eagerToolExecution` + `stopWhen` (**Slice 47**); `@mastra/editor` Prompt Blocks (Apache 2.0) + *Triage Rules Engine* + anti-autoaprovação estrutural (**Slice 48**); Voz STS Realtime + Multi-Repo Worktrees + *Speculative Branching* + Protocolo A2A v1.0 (**Slice 50**). | **Slices 44–48 & Slice 50** |
| **Rodada 4** | Ecossistema Google Stitch (2026): `@google/stitch-sdk` (Apache 2.0), MCP remoto `https://stitch.googleapis.com/mcp`, `DESIGN.md` & CLIs `@google/stitch` / `@google/design.md` | Substituição do `runStitchMcpStdio` legado por `@google/stitch-sdk` autenticado pelo Cofre AES-256-GCM (`google_stitch`), geração Desktop/Mobile + variantes + edição iterativa, screenshot PNG fora de `public/` comparado pelo `AgentBrowser` no `Two-Stage Verifier`, skill `stitch-prototyping-loop`, sync bidirecional `.uzina/DESIGN.md` + fallback `generateVisualPrototypeHtmlWithLlm`, e detecção opcional no `uzina doctor`. | **Slice 45 (Sub-bloco 45.2)** |
