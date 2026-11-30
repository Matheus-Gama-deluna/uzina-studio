import crypto from "node:crypto";
import {
  A2ATaskDispatchResponseSchema,
  ChannelWebhookResponseSchema,
  RealtimeVoiceSessionResponseSchema,
} from "@uzina/contracts";
import { closeDb, getDb } from "@uzina/db";
import { verifySignedUzinaAgentCard, type SignedUzinaAgentCard } from "@uzina/mastra-runtime";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "vitest";
import { POST as authPost } from "../src/app/api/auth/[...all]/route";
import {
  POST as postChannelWebhook,
  resetChannelWebhookReplayGuardForTests,
} from "../src/app/api/agent-controllers/[id]/channels/[platform]/webhook/route";
import { POST as postRealtimeVoiceSession } from "../src/app/api/voice/realtime/session/route";
import { GET as getAgentCard } from "../src/app/api/.well-known/[agentId]/agent-card.json/route";
import { POST as postA2ATask } from "../src/app/api/a2a/[agentId]/route";
import { resetAuthForTests } from "../src/lib/auth";

function cookieOf(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0]?.trim() ?? "")
    .filter(Boolean)
    .join("; ");
}

describe("Wave 4 — Rotas Web (Channels, Realtime Voice & A2A v1.0)", () => {
  const savedEnv = {
    channelSecret: process.env.UZINA_CHANNEL_WEBHOOK_SECRET,
    channelAllowed: process.env.UZINA_CHANNEL_ALLOWED_IDS,
    channelProject: process.env.UZINA_CHANNEL_PROJECT_ID,
    a2aSecret: process.env.UZINA_A2A_CARD_SIGNING_SECRET,
  };
  let authCookie = "";

  beforeAll(async () => {
    await closeDb();
    resetAuthForTests();
    await getDb();
    const res = await authPost(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          email: `wave4-${crypto.randomUUID().slice(0, 8)}@uzina.local`,
          password: "StrongPassword123!",
          name: "Wave 4 Operator",
        }),
      })
    );
    expect(res.status).toBe(200);
    authCookie = cookieOf(res);
  });

  afterEach(() => {
    resetChannelWebhookReplayGuardForTests();
    if (savedEnv.channelSecret === undefined) {
      delete process.env.UZINA_CHANNEL_WEBHOOK_SECRET;
    } else {
      process.env.UZINA_CHANNEL_WEBHOOK_SECRET = savedEnv.channelSecret;
    }
    if (savedEnv.channelAllowed === undefined) {
      delete process.env.UZINA_CHANNEL_ALLOWED_IDS;
    } else {
      process.env.UZINA_CHANNEL_ALLOWED_IDS = savedEnv.channelAllowed;
    }
    if (savedEnv.channelProject === undefined) {
      delete process.env.UZINA_CHANNEL_PROJECT_ID;
    } else {
      process.env.UZINA_CHANNEL_PROJECT_ID = savedEnv.channelProject;
    }
    if (savedEnv.a2aSecret === undefined) {
      delete process.env.UZINA_A2A_CARD_SIGNING_SECRET;
    } else {
      process.env.UZINA_A2A_CARD_SIGNING_SECRET = savedEnv.a2aSecret;
    }
  });

  afterAll(async () => {
    await closeDb();
    resetAuthForTests();
  });

  test("POST /api/agent-controllers/[id]/channels/[platform]/webhook valida plataforma, HMAC, allowlist e anti-replay", async () => {
    const res400Platform = await postChannelWebhook(
      new Request("http://localhost:3000/api/agent-controllers/c1/channels/irc/webhook", {
        method: "POST",
        body: "{}",
      }),
      { params: Promise.resolve({ id: "c1", platform: "irc" }) }
    );
    expect(res400Platform.status).toBe(400);

    delete process.env.UZINA_CHANNEL_WEBHOOK_SECRET;
    const res503 = await postChannelWebhook(
      new Request(
        "http://localhost:3000/api/agent-controllers/c1/channels/telegram/webhook",
        { method: "POST", body: "{}" }
      ),
      { params: Promise.resolve({ id: "c1", platform: "telegram" }) }
    );
    expect(res503.status).toBe(503);

    process.env.UZINA_CHANNEL_WEBHOOK_SECRET = "tg-secret-49";
    process.env.UZINA_CHANNEL_ALLOWED_IDS = "chat-100";
    process.env.UZINA_CHANNEL_PROJECT_ID = "11111111-1111-4111-8111-111111111111";

    const payload = JSON.stringify({
      eventId: "tg-ev-1",
      externalChannelId: "chat-100",
      externalUserId: "user-1",
      text: "Iniciar build",
      timestamp: new Date().toISOString(),
    });

    const expiredPayload = JSON.stringify({
      eventId: "tg-ev-old",
      externalChannelId: "chat-100",
      externalUserId: "user-1",
      text: "Antigo",
      timestamp: new Date(Date.now() - 3600_000).toISOString(),
    });
    const res401Expired = await postChannelWebhook(
      new Request(
        "http://localhost:3000/api/agent-controllers/c1/channels/telegram/webhook",
        {
          method: "POST",
          headers: { "x-telegram-bot-api-secret-token": "tg-secret-49" },
          body: expiredPayload,
        }
      ),
      { params: Promise.resolve({ id: "c1", platform: "telegram" }) }
    );
    expect(res401Expired.status).toBe(401);

    const res401 = await postChannelWebhook(
      new Request(
        "http://localhost:3000/api/agent-controllers/c1/channels/telegram/webhook",
        {
          method: "POST",
          headers: { "x-telegram-bot-api-secret-token": "invalid" },
          body: payload,
        }
      ),
      { params: Promise.resolve({ id: "c1", platform: "telegram" }) }
    );
    expect(res401.status).toBe(401);

    const res200 = await postChannelWebhook(
      new Request(
        "http://localhost:3000/api/agent-controllers/c1/channels/telegram/webhook",
        {
          method: "POST",
          headers: { "x-telegram-bot-api-secret-token": "tg-secret-49" },
          body: payload,
        }
      ),
      { params: Promise.resolve({ id: "c1", platform: "telegram" }) }
    );
    expect(res200.status).toBe(200);
    const parsed = ChannelWebhookResponseSchema.parse(await res200.json());
    expect(parsed.accepted).toBe(true);
    expect(parsed.routedAction).toBe("queued_to_session");

    const res409 = await postChannelWebhook(
      new Request(
        "http://localhost:3000/api/agent-controllers/c1/channels/telegram/webhook",
        {
          method: "POST",
          headers: { "x-telegram-bot-api-secret-token": "tg-secret-49" },
          body: payload,
        }
      ),
      { params: Promise.resolve({ id: "c1", platform: "telegram" }) }
    );
    expect(res409.status).toBe(409);
  });

  test("POST /api/voice/realtime/session exige sessão e retorna metadados seguros sem chave", async () => {
    const res401 = await postRealtimeVoiceSession(
      new Request("http://localhost:3000/api/voice/realtime/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: "google_live" }),
      })
    );
    expect(res401.status).toBe(401);

    const res200 = await postRealtimeVoiceSession(
      new Request("http://localhost:3000/api/voice/realtime/session", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: authCookie,
        },
        body: JSON.stringify({
          provider: "google_live",
          enableBargeIn: true,
          fallbackToTurnVoice: true,
        }),
      })
    );
    expect(res200.status).toBe(200);
    const parsed = RealtimeVoiceSessionResponseSchema.parse(await res200.json());
    expect(parsed.transport).toBe("turn_voice_fallback");
    expect(parsed.enableBargeIn).toBe(true);
  });

  test("Agent Card JWS (/.well-known) e despacho A2A v1.0 (/api/a2a/[agentId])", async () => {
    process.env.UZINA_A2A_CARD_SIGNING_SECRET = "a2a-web-secret-50";

    const res404 = await getAgentCard(
      new Request("http://localhost:3000/api/.well-known/unknown/agent-card.json"),
      { params: Promise.resolve({ agentId: "unknown" }) }
    );
    expect(res404.status).toBe(404);

    const resCard = await getAgentCard(
      new Request(
        "http://localhost:3000/api/.well-known/software_architect/agent-card.json"
      ),
      { params: Promise.resolve({ agentId: "software_architect" }) }
    );
    expect(resCard.status).toBe(200);
    expect(resCard.headers.get("cache-control")).toBe("no-store");
    const card = (await resCard.json()) as SignedUzinaAgentCard;
    expect(card.id).toBe("software_architect");
    expect(card.protocolVersion).toBe("1.0");
    expect(verifySignedUzinaAgentCard(card, "a2a-web-secret-50")).toBe(true);

    const resA2aIdor = await postA2ATask(
      new Request("http://localhost:3000/api/a2a/software_architect", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: authCookie,
        },
        body: JSON.stringify({
          deliverableId: "99999999-9999-4999-8999-999999999999",
          message: "IDOR bloqueado",
        }),
      }),
      { params: Promise.resolve({ agentId: "software_architect" }) }
    );
    expect(resA2aIdor.status).toBe(404);

    const resA2a401 = await postA2ATask(
      new Request("http://localhost:3000/api/a2a/software_architect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "Analisar" }),
      }),
      { params: Promise.resolve({ agentId: "software_architect" }) }
    );
    expect(resA2a401.status).toBe(401);

    const resA2a200 = await postA2ATask(
      new Request("http://localhost:3000/api/a2a/software_architect", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: authCookie,
        },
        body: JSON.stringify({ message: "Analisar arquitetura A2A" }),
      }),
      { params: Promise.resolve({ agentId: "software_architect" }) }
    );
    expect(resA2a200.status).toBe(200);
    const a2aBody = A2ATaskDispatchResponseSchema.parse(await resA2a200.json());
    expect(a2aBody.protocolVersion).toBe("1.0");
    expect(a2aBody.state).toBe("completed");
  });
});
