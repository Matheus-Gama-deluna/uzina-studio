import crypto from "node:crypto";
import path from "node:path";
import { closeDb, getDb } from "@uzina/db";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  AcpSecurityError,
  ChannelWebhookReplayGuard,
  SymbolLockManager,
  buildSignedUzinaAgentCard,
  coordinateMultiRepoWorktrees,
  createUzinaAcpAgent,
  createUzinaRealtimeVoiceSessionScoped,
  createValidatedA2APeerAgent,
  dispatchUzinaA2ATaskScoped,
  routeSelfHostedChannelWebhook,
  runSpeculativeBranching,
  validateAcpRunnerProfile,
  verifyChannelWebhookSignature,
  verifySignedUzinaAgentCard,
} from "../src/index.js";

describe("Wave 4 Consolidada — Slices 49 e 50", () => {
  beforeAll(async () => {
    await closeDb();
    await getDb({ dataDir: ":memory:" });
  });

  afterAll(async () => {
    await closeDb();
  });

  describe("Slice 49 — ACP Allowlist & Canais Self-Hosted", () => {
    test.each([
      { name: "binário fora da allowlist (bash)", input: { id: "bad-1", command: "bash", args: [] } },
      { name: "binário fora da allowlist (sh)", input: { id: "bad-2", command: "sh", args: ["-c", "id"] } },
      { name: "metacaractere em args", input: { id: "bad-3", command: "opencode", args: ["acp; rm -rf /"] } },
      { name: "subshell em args", input: { id: "bad-4", command: "claude", args: ["$(whoami)"] } },
    ])("rejeita perfil ACP inseguro: $name", ({ input }) => {
      expect(() => validateAcpRunnerProfile(input)).toThrow(AcpSecurityError);
    });

    test("createUzinaAcpAgent aceita comando na allowlist e cria instância isolada", () => {
      const profile = validateAcpRunnerProfile({
        id: "acp-opencode",
        command: "opencode",
        args: ["acp"],
        timeoutMs: 30_000,
        requirePermissionBridge: true,
        persistSession: true,
      });
      const agent = createUzinaAcpAgent({
        profile,
        description: "Agente ACP OpenCode no Workspace Uzina",
        workspaceRoot: process.cwd(),
      });
      expect(agent.id).toBe("acp-opencode");
      expect(agent.name).toBe("Uzina ACP (opencode)");
    });

    test("verifyChannelWebhookSignature valida Slack (com janela de frescor), Telegram e Discord/Teams", () => {
      const secret = "chan-secret-49";
      const body = JSON.stringify({ text: "oi" });
      const ts = String(Math.floor(Date.now() / 1000));
      const expiredTs = String(Math.floor(Date.now() / 1000) - 3600);

      const slackSig = `v0=${crypto
        .createHmac("sha256", secret)
        .update(`v0:${ts}:${body}`, "utf8")
        .digest("hex")}`;
      expect(
        verifyChannelWebhookSignature({
          platform: "slack",
          rawBody: body,
          signingSecret: secret,
          signatureHeader: slackSig,
          timestampHeader: ts,
        })
      ).toBe(true);
      expect(
        verifyChannelWebhookSignature({
          platform: "slack",
          rawBody: body,
          signingSecret: secret,
          signatureHeader: `v0=${crypto
            .createHmac("sha256", secret)
            .update(`v0:${expiredTs}:${body}`, "utf8")
            .digest("hex")}`,
          timestampHeader: expiredTs,
        })
      ).toBe(false);
      expect(
        verifyChannelWebhookSignature({
          platform: "slack",
          rawBody: body,
          signingSecret: secret,
          signatureHeader: null,
          timestampHeader: ts,
        })
      ).toBe(false);

      expect(
        verifyChannelWebhookSignature({
          platform: "telegram",
          rawBody: body,
          signingSecret: secret,
          signatureHeader: secret,
        })
      ).toBe(true);
      expect(
        verifyChannelWebhookSignature({
          platform: "telegram",
          rawBody: body,
          signingSecret: secret,
          signatureHeader: "wrong-token",
        })
      ).toBe(false);

      const discordSig = `sha256=${crypto
        .createHmac("sha256", secret)
        .update(body, "utf8")
        .digest("hex")}`;
      expect(
        verifyChannelWebhookSignature({
          platform: "discord",
          rawBody: body,
          signingSecret: secret,
          signatureHeader: discordSig,
        })
      ).toBe(true);
    });

    test("ChannelWebhookReplayGuard e routeSelfHostedChannelWebhook aplicam TTL e allowlist de canal", () => {
      const guard = new ChannelWebhookReplayGuard(30_000);
      expect(guard.checkAndMark("ev-1", 1000)).toBe(true);
      expect(guard.checkAndMark("ev-1", 2000)).toBe(false);
      expect(guard.checkAndMark("ev-1", 32_000)).toBe(true);

      const dispatched: string[] = [];
      const binding = {
        id: "b-1",
        platform: "slack" as const,
        projectId: "11111111-1111-4111-8111-111111111111",
        allowedExternalChannelIds: ["C-ALLOWED"],
        enabled: true,
        hasBotToken: true,
        hasSigningSecret: true,
      };

      const okRes = routeSelfHostedChannelWebhook({
        controllerId: "ctrl-1",
        binding,
        event: {
          eventId: "ev-ok",
          externalChannelId: "C-ALLOWED",
          externalUserId: "U-1",
          text: "Executar auditoria",
          timestamp: new Date().toISOString(),
        },
        onDispatchToSession: (d) => dispatched.push(d.text),
      });
      expect(okRes.accepted).toBe(true);
      expect(okRes.routedAction).toBe("queued_to_session");
      expect(dispatched).toEqual(["Executar auditoria"]);

      const ignoredRes = routeSelfHostedChannelWebhook({
        controllerId: "ctrl-1",
        binding,
        event: {
          eventId: "ev-blocked",
          externalChannelId: "C-UNKNOWN",
          externalUserId: "U-2",
          text: "Mensagem não autorizada",
          timestamp: new Date().toISOString(),
        },
        onDispatchToSession: (d) => dispatched.push(d.text),
      });
      expect(ignoredRes.accepted).toBe(false);
      expect(ignoredRes.routedAction).toBe("ignored_unlisted_channel");
      expect(dispatched).toHaveLength(1);
    });
  });

  describe("Slice 50 — Voz Realtime, Multi-Repo, Speculative Branching & A2A v1.0", () => {
    test("createUzinaRealtimeVoiceSessionScoped faz fallback para Slice 37 sem chave e cria sessão isolada com chave", async () => {
      const { db } = await getDb();
      const orgId = "11111111-1111-4111-8111-111111111111";

      const fallbackHandle = await createUzinaRealtimeVoiceSessionScoped(db, {
        organizationId: orgId,
        config: {
          provider: "google_live",
          enableBargeIn: true,
          fallbackToTurnVoice: true,
        },
      });
      expect(fallbackHandle.response.transport).toBe("turn_voice_fallback");
      expect(fallbackHandle.voiceInstance).toBeNull();
      expect(fallbackHandle.response.fallbackReason).toContain("Slice 37");

      const liveHandle = await createUzinaRealtimeVoiceSessionScoped(db, {
        organizationId: orgId,
        overrideApiKeyForTest: "AIza-fake-test-key",
        config: {
          provider: "google_live",
          enableBargeIn: true,
          fallbackToTurnVoice: true,
        },
      });
      expect(liveHandle.response.transport).toBe("websocket_realtime");
      expect(JSON.stringify(liveHandle.response)).not.toContain("AIza-fake-test-key");
      liveHandle.interrupt();

      await expect(
        createUzinaRealtimeVoiceSessionScoped(db, {
          organizationId: orgId,
          config: {
            provider: "openai_realtime",
            enableBargeIn: true,
            fallbackToTurnVoice: false,
          },
        })
      ).rejects.toThrow(/indisponível no Cofre/);
    });

    test("coordinateMultiRepoWorktrees isola paths, aplica locks por repositório e detecta conflito", () => {
      const lockMgr = new SymbolLockManager();
      const baseDir = path.resolve(process.cwd(), ".worktrees");
      const binding = {
        projectId: "11111111-1111-4111-8111-111111111111",
        deliverableId: "22222222-2222-4222-8222-222222222222",
        repositories: [
          {
            id: "repo-api",
            name: "backend-api",
            role: "backend" as const,
            repoPathOrUrl: "/repos/api",
            baseBranch: "main",
          },
          {
            id: "repo-web",
            name: "frontend-web",
            role: "frontend" as const,
            repoPathOrUrl: "/repos/web",
            baseBranch: "main",
          },
        ],
      };

      const coord = coordinateMultiRepoWorktrees({
        binding,
        worktreesBaseDir: baseDir,
        symbolLockManager: lockMgr,
        symbolsByRepoId: {
          "repo-api": ["AuthService"],
          "repo-web": ["LoginForm"],
        },
      });
      expect(coord.worktrees).toHaveLength(2);
      expect(coord.linkedDeliveryTag).toBe("uzina-delivery-22222222");
      expect(coord.worktrees[0]?.worktreePath.startsWith(baseDir)).toBe(true);
      expect(coord.worktrees[1]?.branchName).toBe("uzina/frontend/22222222");

      // Conflito no mesmo símbolo do mesmo repo por outro entregável
      expect(() =>
        coordinateMultiRepoWorktrees({
          binding: {
            ...binding,
            deliverableId: "33333333-3333-4333-8333-333333333333",
          },
          worktreesBaseDir: baseDir,
          symbolLockManager: lockMgr,
          symbolsByRepoId: { "repo-api": ["AuthService"] },
        })
      ).toThrow(/Conflito de lock AST/);

      coord.releaseAllLocks();
    });

    test("runSpeculativeBranching promove candidato vencedor e limpa worktree perdedor", async () => {
      const cleaned: string[] = [];
      const result = await runSpeculativeBranching({
        config: {
          deliverableId: "22222222-2222-4222-8222-222222222222",
          sourceThreadId: "thread-root-1",
          candidateCount: 2,
          selectionPolicy: "verifier_score_then_tokens",
        },
        copyThread: async (src, idx) => `${src}-fork-${idx}`,
        executeCandidate: async ({ candidateIndex }) =>
          candidateIndex === 0
            ? {
                worktreePath: "/tmp/wt-0",
                verifierScore: 0.9,
                totalTokens: 12_000,
                summary: "Plano A",
              }
            : {
                worktreePath: "/tmp/wt-1",
                verifierScore: 0.9,
                totalTokens: 7_500,
                summary: "Plano B (mais econômico)",
              },
        cleanupLoserWorktree: async (wt) => {
          cleaned.push(wt);
        },
      });

      expect(result.winner.candidateIndex).toBe(1);
      expect(result.winner.threadId).toBe("thread-root-1-fork-1");
      expect(result.loser.worktreePath).toBe("/tmp/wt-0");
      expect(result.cleanedLoserWorktree).toBe(true);
      expect(cleaned).toEqual(["/tmp/wt-0"]);
    });

    test("A2A v1.0 assina/verifica Agent Card JWS, bloqueia SSRF e despacha tarefa", async () => {
      const secret = "a2a-jws-secret-50";
      const card = buildSignedUzinaAgentCard({
        agentId: "software_architect",
        name: "Uzina Architect",
        description: "Arquiteto de software",
        endpointUrl: "https://studio.uzina.dev/api/a2a/software_architect",
        signingSecret: secret,
      });

      expect(verifySignedUzinaAgentCard(card, secret)).toBe(true);
      expect(verifySignedUzinaAgentCard(card, "wrong-secret")).toBe(false);
      expect(
        verifySignedUzinaAgentCard({ ...card, name: "Tampered" }, secret)
      ).toBe(false);

      const peer = createValidatedA2APeerAgent({
        id: "peer-1",
        name: "External Peer",
        url: "https://peer.example.com/a2a",
        verifyAgentCard: true,
        allowedHosts: ["peer.example.com"],
        timeoutMs: 15_000,
      });
      expect(peer.id).toBe("peer-1");

      expect(() =>
        createValidatedA2APeerAgent({
          id: "peer-ssrf-meta",
          name: "SSRF Meta",
          url: "https://169.254.169.254/latest/meta-data",
          verifyAgentCard: true,
          allowedHosts: ["169.254.169.254"],
          timeoutMs: 15_000,
        })
      ).toThrow(/HTTPS público|loopback|privada/);

      expect(() =>
        createValidatedA2APeerAgent({
          id: "peer-ssrf-cgnat",
          name: "SSRF CGNAT",
          url: "https://100.64.0.1/a2a",
          verifyAgentCard: true,
          allowedHosts: ["100.64.0.1"],
          timeoutMs: 15_000,
        })
      ).toThrow(/HTTPS público|loopback|privada/);

      expect(() =>
        createValidatedA2APeerAgent({
          id: "peer-host-mismatch",
          name: "Host Mismatch",
          url: "https://evil.example.com/a2a",
          verifyAgentCard: true,
          allowedHosts: ["peer.example.com"],
          timeoutMs: 15_000,
        })
      ).toThrow(/allowedHosts/);

      const { db } = await getDb({ dataDir: ":memory:" });
      await expect(
        dispatchUzinaA2ATaskScoped(db, {
          agentId: "software_architect",
          organizationId: "11111111-1111-4111-8111-111111111111",
          request: {
            deliverableId: "99999999-9999-4999-8999-999999999999",
            message: "Tentativa IDOR cross-tenant",
          },
        })
      ).rejects.toThrow(/não encontrado na organização/);

      const dispatched = await dispatchUzinaA2ATaskScoped(db, {
        agentId: "software_architect",
        organizationId: "11111111-1111-4111-8111-111111111111",
        request: { message: "Revisar arquitetura do módulo de pagamentos" },
      });
      expect(dispatched.protocolVersion).toBe("1.0");
      expect(dispatched.state).toBe("completed");
      expect(dispatched.agentId).toBe("software_architect");
    });
  });
});
