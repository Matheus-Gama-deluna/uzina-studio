# Dossiê Wave 1 (Slices 43 + 44) — Paridade do Builder, Context Engineering & Memória Avançada

* **Branch:** `feat/wave-1-slices-43-44-builder-parity-context-memory`
* **Data:** 2026-11-28
* **Blueprint de Origem:** [plano-mestre-evolucao-agentes-v3-slices-43-50.md](file:///c:/Users/gamam/OneDrive/Documentos/_Fabrica_softwares/docs/planos/plano-mestre-evolucao-agentes-v3-slices-43-50.md)
* **Escopo:** Slices 43 e 44 agrupados (backend core em `@uzina/contracts` e `@uzina/mastra-runtime`).

---

## 1. Entregas Técnicas

### Slice 43 — Paridade do Builder (`MastraWorkspaceExecutorAdapter`), Resiliência & Prompt Caching
* **`packages/contracts/src/finops.ts`:** `HarnessRuntimeOptionsSchema`, `DEFAULT_HARNESS_RUNTIME_OPTIONS` e `HarnessRuntimeOptions`.
* **`packages/mastra-runtime/src/processors.ts`:**
  * `createUzinaStuckDetectorProcessor`: conecta `StuckDetector` aos hooks `processToolResult` e `processOutputStep` usando `TripWire` (`abort(..., { retry: true })` na 2ª falha exigindo causa-raiz e `abort(..., { retry: false })` em `StuckAlert` fatal).
  * `createUzinaSkillsCatalogProcessor`: resolve dinamicamente `controllerMode` (`plan`/`build`/`review`/`research`) sem papel hardcoded.
* **`packages/mastra-runtime/src/model-resolver.ts`:**
  * `resolveFallbackChainForRole`: cadeia ordenada de fallback por organização.
  * `buildCacheableSystemInstructions`: separa prefixo estático cacheável (`cacheControl: { type: "ephemeral" }` para Anthropic) do sufixo dinâmico.
  * `UzinaVaultModelGateway` (`MastraModelGateway` + `ModelsDevGateway`): resolve provedores e chaves AES-256-GCM sem expor credenciais no ambiente.
* **`packages/mastra-runtime/src/workspace-adapter.ts`:**
  * `AST_EDIT` (`@ast-grep/napi`) e `requireReadBeforeWrite: true` habilitados no `Workspace`.
  * `maxProcessorRetries: 3`, `prepareStep`, `structuredOutput` nativo (com fallback JSON seguro), extração real de `cacheReadTokens` e `stuckAlert`.

### Slice 44 — Context Engineering & Memória Avançada
* **`packages/mastra-runtime/src/tool-offload-processor.ts`:**
  * `offloadToolResultPayload` + `createUzinaToolResultOffloadProcessor`: redige segredos, grava payloads acima de `maxInlineBytes` em `.uzina/scratch/` (contido por `assertPathInsideWorkspace` e excluído em `.git/info/exclude`) e devolve ponteiro compacto (`head`/`tail`).
  * `createUzinaTransientContextFilter`: wrapper tipado de `ToolCallFilter` preservando apenas os últimos passos no prompt.
* **`packages/mastra-runtime/src/processors.ts`:**
  * `UnicodeNormalizer` e `splitToolsForProgressiveDisclosure` alimentando `ToolSearchProcessor` com `deferredTools` reais.
* **`packages/mastra-runtime/src/memory-runtime.ts`:**
  * `activateAfterIdleSeconds` + `skillResultRedactor()` no `beforeObservation`.
  * `mergeUzinaWorkingMemoryScoped` (atômico quando suportado + fallback `deepMergeWorkingMemory` em `MemoryLibSQL`), `createReadOnlyAuditorMemory` (`readOnly: true`) e `copyThreadForForkedSubagent` (`copyThread`).
* **`packages/mastra-runtime/src/controller.ts` & `errors.ts`:**
  * Remoção de `role: "software_architect"` hardcoded, subagentes governados (`codebase_scout` `forked: true` read-only e `security_reviewer` `forked: false`) e `createUzinaThreadLock` com erro `409 THREAD_LOCKED`.
* **`packages/mastra-runtime/src/qmd.ts`:**
  * Suporte a `enableRerank` + `QmdReranker` sobre os top-20 resultados RRF com fallback gracioso.

---

## 2. Evidências de Verificação

* **Suíte Dedicada:** `packages/mastra-runtime/tests/wave1-slices-43-44.test.ts` (16 testes verdes com PGlite `:memory:` e `LibSQLStore` reais).
* **Conformidade Apache 2.0:** `node scripts/check-no-ee.mjs` (exit `0`).
* **Build, Lint, Typecheck & Testes Globais:** `pnpm verify` (`34/34` tasks verdes).
* **Revisores:** `test-critic` (`Model: "flash"`) + `factory-verifier` (`Model: "inherit"`).
