import crypto from "node:crypto";
import {
  TraceSummaryResponseSchema,
  TriageEvaluationResultSchema,
} from "@uzina/contracts";
import { closeDb, getDb } from "@uzina/db";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { POST as authPost } from "../src/app/api/auth/[...all]/route";
import { GET as getClients } from "../src/app/api/clients/route";
import { GET as getTracesSummary } from "../src/app/api/finops/traces/summary/route";
import {
  POST as postFactoryWebhook,
  resetFactoryWebhookReplayGuardForTests,
} from "../src/app/api/webhooks/factory/route";
import { resetAuthForTests } from "../src/lib/auth";

function cookieOf(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0]?.trim() ?? "")
    .filter(Boolean)
    .join("; ");
}

async function signUpTestOperator(
  email: string,
  name: string
): Promise<{ cookie: string; organizationId: string }> {
  const res = await authPost(
    new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        email,
        password: "StrongPassword123!",
        name,
      }),
    })
  );
  expect(res.status).toBe(200);
  const cookie = cookieOf(res);

  const clientsRes = await getClients(
    new Request("http://localhost:3000/api/clients", {
      method: "GET",
      headers: { cookie },
    })
  );
  expect(clientsRes.status).toBe(200);
  const clientsBody = (await clientsRes.json()) as {
    items?: Array<{ organizationId: string }>;
  };
  const organizationId = clientsBody.items?.[0]?.organizationId;
  expect(typeof organizationId).toBe("string");
  return { cookie, organizationId: organizationId! };
}

function signWebhookBody(body: string, secret: string): string {
  return `sha256=${crypto
    .createHmac("sha256", secret)
    .update(body, "utf8")
    .digest("hex")}`;
}

describe("Wave 3 — Rotas Web (/api/finops/traces/summary & /api/webhooks/factory)", () => {
  const originalWebhookSecret = process.env.UZINA_FACTORY_WEBHOOK_SECRET;
  let authCookie = "";
  let orgId = "";

  beforeAll(async () => {
    await closeDb();
    resetAuthForTests();
    await getDb();
    const user = await signUpTestOperator(
      `wave3-${crypto.randomUUID().slice(0, 8)}@uzina.local`,
      "Wave 3 Operator"
    );
    authCookie = user.cookie;
    orgId = user.organizationId;
  });

  afterEach(() => {
    resetFactoryWebhookReplayGuardForTests();
    if (originalWebhookSecret === undefined) {
      delete process.env.UZINA_FACTORY_WEBHOOK_SECRET;
    } else {
      process.env.UZINA_FACTORY_WEBHOOK_SECRET = originalWebhookSecret;
    }
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await closeDb();
    resetAuthForTests();
  });

  test("GET /api/finops/traces/summary valida 401 sem sessão, 400 em query inválida e 200 escopado ao tenant", async () => {
    const res401 = await getTracesSummary(
      new Request("http://localhost:3000/api/finops/traces/summary", {
        method: "GET",
      })
    );
    expect(res401.status).toBe(401);

    const res400 = await getTracesSummary(
      new Request(
        "http://localhost:3000/api/finops/traces/summary?projectId=not-a-uuid",
        {
          method: "GET",
          headers: { cookie: authCookie },
        }
      )
    );
    expect(res400.status).toBe(400);

    const res200 = await getTracesSummary(
      new Request("http://localhost:3000/api/finops/traces/summary?limit=10", {
        method: "GET",
        headers: { cookie: authCookie },
      })
    );
    expect(res200.status).toBe(200);
    const body = TraceSummaryResponseSchema.parse(await res200.json());
    expect(body.organizationId).toBe(orgId);
    expect(body.totalTraces).toBeGreaterThanOrEqual(0);
  });

  test("POST /api/webhooks/factory cobre 503, 401, 400 (JSON/schema inválido), 200 (auto_plan e spam->reject) e 409 (replay)", async () => {
    delete process.env.UZINA_FACTORY_WEBHOOK_SECRET;
    const basePayload = {
      deliveryId: "deliv-webhook-1",
      eventType: "issues.labeled",
      repository: "uzina/studio",
      authorLogin: "octocat",
      labels: ["uzina-auto"],
      severity: "high",
      title: "Implementar rota de saúde",
      body: "Detalhes",
      receivedAt: new Date().toISOString(),
    };
    const payload = JSON.stringify(basePayload);

    const res503 = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        body: payload,
      })
    );
    expect(res503.status).toBe(503);

    const secret = "test-webhook-secret-46-48";
    process.env.UZINA_FACTORY_WEBHOOK_SECRET = secret;

    const res401 = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        headers: { "x-uzina-signature-256": "sha256=deadbeef" },
        body: payload,
      })
    );
    expect(res401.status).toBe(401);

    const badJson = "{not-json";
    const res400Json = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        headers: { "x-uzina-signature-256": signWebhookBody(badJson, secret) },
        body: badJson,
      })
    );
    expect(res400Json.status).toBe(400);

    const badSchema = JSON.stringify({ eventType: "issues.labeled" });
    const res400Schema = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        headers: { "x-uzina-signature-256": signWebhookBody(badSchema, secret) },
        body: badSchema,
      })
    );
    expect(res400Schema.status).toBe(400);

    const validSig = signWebhookBody(payload, secret);
    const res200 = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-uzina-signature-256": validSig,
        },
        body: payload,
      })
    );
    expect(res200.status).toBe(200);
    const parsed200 = TriageEvaluationResultSchema.parse(await res200.json());
    expect(parsed200.action).toBe("auto_plan");
    expect(parsed200.deliveryId).toBe("deliv-webhook-1");

    const res409 = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-uzina-signature-256": validSig,
        },
        body: payload,
      })
    );
    expect(res409.status).toBe(409);

    const spamPayload = JSON.stringify({
      ...basePayload,
      deliveryId: "deliv-webhook-spam",
      labels: ["spam"],
    });
    const resSpam = await postFactoryWebhook(
      new Request("http://localhost:3000/api/webhooks/factory", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-uzina-signature-256": signWebhookBody(spamPayload, secret),
        },
        body: spamPayload,
      })
    );
    expect(resSpam.status).toBe(200);
    const parsedSpam = TriageEvaluationResultSchema.parse(await resSpam.json());
    expect(parsedSpam.action).toBe("reject");
  });

  test("TraceSummaryResponseSchema valida payload vazio e populado", () => {
    const emptyParsed = TraceSummaryResponseSchema.parse({
      organizationId: "11111111-1111-4111-8111-111111111111",
      projectId: null,
      totalTraces: 0,
      feedbackCount: 0,
      averageFeedbackScore: null,
      recentTraces: [],
      experiments: [],
    });
    expect(emptyParsed.totalTraces).toBe(0);
    expect(emptyParsed.recentTraces).toEqual([]);

    const populatedParsed = TraceSummaryResponseSchema.parse({
      organizationId: "11111111-1111-4111-8111-111111111111",
      projectId: null,
      totalTraces: 1,
      feedbackCount: 1,
      averageFeedbackScore: 1,
      recentTraces: [
        {
          traceId: "trace-abc",
          deliverableId: null,
          stage: "stage_build",
          actorRole: "builder",
          status: "ok",
          latencyMs: 120,
          totalTokens: 500,
          estimatedCostUsd: 0.01,
          feedbackScore: 1,
          createdAt: new Date().toISOString(),
        },
      ],
      experiments: [],
    });
    expect(populatedParsed.totalTraces).toBe(1);
    expect(populatedParsed.averageFeedbackScore).toBe(1);
  });
});
