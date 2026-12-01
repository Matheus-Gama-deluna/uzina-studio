# Dossiê do Slice 45 — HITL Native Approval, `@mastra/mcp`, `@mastra/ai-sdk`, `@google/stitch-sdk` & `@mastra/agent-browser`

- **Onda:** 2 (Plano Mestre v3 — Slices 43–50)
- **Branch:** `feat/wave-2-slice-45-hitl-mcp-stitch-browser`
- **Status:** Concluído e Validado (`pnpm verify` + `check-no-ee` + `test-critic` + `appsec-auditor` + `factory-verifier`)
- **GAPs Resolvidos:** `GAP-V3-08`, `GAP-V3-09`, `GAP-V3-14`, `GAP-V3-18`, `GAP-V3-21`

## 1. Entregas Principais

### Sub-bloco 45.1 — HITL Approval, `@mastra/mcp` & Browser Governance
- **Contratos & DB:**
  - `packages/contracts/src/mcp-config.ts`: `CreateMcpServerSchema` (anti-SSRF, allowlist `ALLOWED_MCP_STDIO_COMMANDS`), `UpdateMcpServerSchema` (anti-bypass `allowedHosts`), `McpJsonRpcRequestSchema`.
  - `packages/contracts/src/decisions.ts` & `enums.ts`: `"tool_call_approval"` e `ToolCallApprovalPayloadSchema`.
  - `packages/db/src/schema/mcp.ts` + `drizzle/0015_workable_may_parker.sql`: tabela `mcp_servers` multi-tenant (`organization_id`, `project_id`, `encrypted_auth_header` AES-256-GCM) e coluna `screenshot_storage_path` em `design_prototypes`.
  - `packages/core/src/vault.ts`: `encryptScopedSecret` / `decryptScopedSecret` (AES-256-GCM com AAD escopado).
- **MCP Gateway (`packages/mastra-runtime/src/mcp-gateway.ts`):**
  - CRUD escopado (`list/create/update/deleteProjectMcpServersScoped`) com bloqueio de redirecionamento de `authHeader` sem reinformação.
  - `createProjectMcpClientScoped` (`@mastra/mcp@2.11.0`): filtro por `allowedRoles`, anti-SSRF, `allowedHosts` e `env: { PATH }` mínimo para `stdio`.
  - `createUzinaReadOnlyMcpServer` + `handleUzinaMcpJsonRpcRequest`: servidor MCP read-only **Apache 2.0 puro (sem `fga`)** expondo `search_qmd_memories`, `read_project_deliverables` e `read_deliverable_evidence_and_diff`.
- **HITL & Controller (`controller.ts`, `workspace-adapter.ts`, `service.ts`):**
  - `resolveUzinaToolCategory`, `toolCategoryResolver`, `createUzinaAgentBrowser`, `onBeforeAgentEnd`, `respondToSessionToolApprovalScoped`.
  - `policyAction === "ask"` suspende criando decisão `tool_call_approval` sanitizada; `resolveDecision` resolve e retoma sessões interativas sem exigir `mastraRunId`.

### Sub-bloco 45.2 — `@google/stitch-sdk`, `@mastra/ai-sdk` & `@mastra/agent-browser`
- **Google Stitch SDK (`packages/mastra-runtime/src/stitch-client.ts`, `prototypes.ts`):**
  - Substituição do `runStitchMcpStdio` legado por `@google/stitch-sdk@0.3.5` (`https://stitch.googleapis.com/mcp`, timeout 240s) autenticado pelo Cofre AES-256-GCM (`google_stitch`).
  - Fallback resiliente automático para LLM (`source: "llm_fallback"`) em erro `429`/offline/sem chave.
  - Sanitização HTML reforçada (`packages/core/src/prototypes.ts`) e gravação de PNG fora de `apps/web/public/` (`${UZINA_DATA_DIR}/uploads/prototypes/`), servido apenas via `GET /api/prototypes/[id]/image`.
  - 4 tools Zod adicionadas para `ux_designer` (`stitch_generate_screen`, `stitch_generate_variants`, `stitch_edit_screen`, `stitch_sync_design_system`) + skill `packages/skills/stitch-prototyping-loop/SKILL.md`.
- **Streaming SSE & Browser QA:**
  - `apps/web/src/app/api/agency/chat/stream/route.ts` atualizado com `withSseHeartbeat(..., 15_000)` de `@mastra/ai-sdk@1.12.1` e cabeçalhos resumíveis.
  - `runAgentBrowserVisualEvidence` em `visual-a11y-verify.ts` usando `@mastra/agent-browser@0.7.0` (`setCookies` isolado do LLM) integrado ao `two-stage-verifier.ts`.
  - UI atualizada (`providers-manager.tsx`, `stitch-prototypes-panel.tsx`) e `uzina doctor` (`apps/cli/src/cli.ts`) com probe opcional de `stitch` / `@google/design.md`.
