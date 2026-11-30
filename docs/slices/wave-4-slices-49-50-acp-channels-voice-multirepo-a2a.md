# Dossiê Consolidado — Wave 4: Slices 49 e 50 (Fechamento do Plano Mestre v3)

> **Branch:** `feat/wave-4-slices-49-50-acp-channels-voice-multirepo-a2a`  
> **Plano Mestre:** `docs/planos/plano-mestre-evolucao-agentes-v3-slices-43-50.md`  
> **Conformidade Apache 2.0:** `node scripts/check-no-ee.mjs` = `0` (zero `@mastra/*-ee` / `ee/`)

---

## 1. Escopo Entregue por Slice

### Slice 49 — Ecossistema Aberto (`@mastra/acp` & Canais Self-Hosted)
- **Contratos (`packages/contracts/src/acp-channels.ts`):** `ALLOWED_ACP_COMMANDS`, `AcpRunnerProfileSchema` (allowlist estrita sem metacaracteres shell), `ChannelPlatformSchema`, `ChannelBindingSchema`, `ChannelWebhookEventSchema` e `ChannelWebhookResponseSchema`.
- **ACP Bridge (`packages/mastra-runtime/src/acp-bridge.ts`):** `validateAcpRunnerProfile`, `createUzinaAcpAgent` e `createUzinaAcpTool` sobre `@mastra/acp@0.4.5` com ambiente mínimo (`{ PATH }`), contenção no `Workspace` e `onPermissionRequest` fail-closed (`cancelled`) quando sem handler HITL.
- **Canais Self-Hosted (`packages/mastra-runtime/src/channels-bridge.ts` & rota `/api/agent-controllers/[id]/channels/[platform]/webhook`):** verificação de assinatura (`timingSafeEqual`) para Slack (`v0:ts:body`), Telegram (`x-telegram-bot-api-secret-token`), Discord e Teams; limite de 256KB; janela anti-replay de 15 minutos + `ChannelWebhookReplayGuard`; e allowlist `allowedExternalChannelIds`.
- **CLI (`apps/cli/src/cli.ts`):** subcomando `uzina acp [--project <id>] [--dry-run] [--json]` respeitando a regra de processo único do PGlite.

### Slice 50 — Voz STS Realtime, Multi-Repo Worktrees, Speculative Branching & A2A v1.0
- **Contratos (`packages/contracts/src/advanced-factory.ts`):** `RealtimeVoiceSessionConfigSchema`, `RealtimeVoiceSessionResponseSchema`, `MultiRepoProjectBindingSchema`, `SpeculativeBranchRunSchema`, `A2AAgentPeerConfigSchema` (anti-SSRF + `allowedHosts`), `A2ATaskDispatchRequestSchema` e `A2ATaskDispatchResponseSchema`.
- **Voz STS Realtime (`packages/mastra-runtime/src/realtime-voice.ts` & `POST /api/voice/realtime/session`):** integração `@mastra/voice-google-gemini-live@0.14.20` e `@mastra/voice-openai-realtime@0.14.10` alimentada exclusivamente pelo Cofre AES-256-GCM em memória (nunca retornada no DTO), *barge-in* (`interrupt`) e fallback transparente para o fluxo STT/TTS do Slice 37.
- **Multi-Repo Worktrees (`packages/mastra-runtime/src/multirepo-orchestrator.ts`):** `coordinateMultiRepoWorktrees` com `assertPathInsideWorkspace`, `SymbolLockManager` isolado por repositório (`repoId::symbol`) e `linkedDeliveryTag` comum.
- **Speculative Branching (`packages/mastra-runtime/src/speculative-branching.ts`):** `runSpeculativeBranching` com 2 candidatos paralelos via `copyThread`, seleção por `verifier_score_then_tokens` e cleanup automático do worktree perdedor.
- **A2A v1.0 (`packages/mastra-runtime/src/a2a-bridge.ts`, `GET /api/.well-known/[agentId]/agent-card.json` & `POST /api/a2a/[agentId]`):** Agent Cards assinados com JWS (`HS256` + `timingSafeEqual`), `createValidatedA2APeerAgent` (`A2AAgent` + anti-SSRF) e persistência de estado em `execution_events` (Gotcha #10).
