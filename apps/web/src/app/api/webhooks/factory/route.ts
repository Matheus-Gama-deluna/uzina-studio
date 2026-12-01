import { NextResponse } from "next/server";
import { FactoryWebhookSignalSchema, type TriageRule } from "@uzina/contracts";
import {
  FactoryWebhookReplayGuard,
  evaluateTriageRules,
  verifyFactoryWebhookSignature,
} from "@uzina/mastra-runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_TRIAGE_RULES: TriageRule[] = [
  {
    id: "reject-spam-wontfix",
    name: "Rejeitar spam ou wontfix",
    trustedAuthors: [],
    requiredLabels: [],
    blockedLabels: [],
    action: "reject",
    priority: 10,
  },
  {
    id: "auto-plan-uzina-auto",
    name: "Planejar automaticamente issues rotuladas uzina-auto",
    trustedAuthors: [],
    requiredLabels: ["uzina-auto"],
    blockedLabels: ["spam", "wontfix", "do-not-run"],
    minSeverity: "medium",
    action: "auto_plan",
    priority: 20,
  },
];

let replayGuard = new FactoryWebhookReplayGuard();

export function resetFactoryWebhookReplayGuardForTests(): void {
  replayGuard = new FactoryWebhookReplayGuard();
}

export async function POST(request: Request) {
  const secret = process.env.UZINA_FACTORY_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: "UZINA_FACTORY_WEBHOOK_SECRET não configurado no servidor." },
      { status: 503 }
    );
  }

  const MAX_WEBHOOK_BYTES = 256 * 1024;
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json(
      { error: "Payload de webhook excede 256KB." },
      { status: 413 }
    );
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return NextResponse.json(
      { error: "Payload de webhook excede 256KB." },
      { status: 413 }
    );
  }
  const signatureHeader =
    request.headers.get("x-uzina-signature-256") ??
    request.headers.get("x-hub-signature-256");

  if (
    !verifyFactoryWebhookSignature({
      rawBody,
      signatureHeader,
      secret,
    })
  ) {
    return NextResponse.json(
      { error: "Assinatura HMAC-SHA256 ausente ou inválida." },
      { status: 401 }
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Payload JSON inválido." },
      { status: 400 }
    );
  }

  const parsedSignal = FactoryWebhookSignalSchema.safeParse({
    ...(typeof parsedJson === "object" && parsedJson !== null
      ? (parsedJson as Record<string, unknown>)
      : {}),
    signatureVerified: true,
  });

  if (!parsedSignal.success) {
    return NextResponse.json(
      { error: "Payload de sinal inválido.", details: parsedSignal.error.issues },
      { status: 400 }
    );
  }

  const receivedAtMs = Date.parse(parsedSignal.data.receivedAt);
  if (
    !Number.isFinite(receivedAtMs) ||
    Math.abs(Date.now() - receivedAtMs) > 15 * 60 * 1000
  ) {
    return NextResponse.json(
      { error: "Timestamp receivedAt fora da janela anti-replay (15 minutos)." },
      { status: 401 }
    );
  }

  if (!replayGuard.checkAndMark(parsedSignal.data.deliveryId)) {
    return NextResponse.json(
      {
        error: `Evento duplicado (replay bloqueado): ${parsedSignal.data.deliveryId}`,
      },
      { status: 409 }
    );
  }

  const normalizedLabels = new Set(
    parsedSignal.data.labels.map((l) => l.toLowerCase())
  );
  const rulesToEvaluate =
    normalizedLabels.has("spam") || normalizedLabels.has("wontfix")
      ? DEFAULT_TRIAGE_RULES
      : DEFAULT_TRIAGE_RULES.filter((r) => r.id !== "reject-spam-wontfix");

  const result = evaluateTriageRules(parsedSignal.data, rulesToEvaluate);
  return NextResponse.json(result, { status: 200 });
}
