import { NextResponse } from "next/server";
import {
  ChannelPlatformSchema,
  ChannelWebhookEventSchema,
} from "@uzina/contracts";
import {
  ChannelWebhookReplayGuard,
  routeSelfHostedChannelWebhook,
  verifyChannelWebhookSignature,
} from "@uzina/mastra-runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CHANNEL_BODY_BYTES = 256 * 1024;
let replayGuard = new ChannelWebhookReplayGuard();

export function resetChannelWebhookReplayGuardForTests(): void {
  replayGuard = new ChannelWebhookReplayGuard();
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; platform: string }> }
) {
  const { id: controllerId, platform: rawPlatform } = await context.params;
  const parsedPlatform = ChannelPlatformSchema.safeParse(rawPlatform);
  if (!parsedPlatform.success) {
    return NextResponse.json(
      { error: "Plataforma de canal não suportada." },
      { status: 400 }
    );
  }
  const platform = parsedPlatform.data;

  const secret = process.env.UZINA_CHANNEL_WEBHOOK_SECRET?.trim();
  const allowedChannelsRaw = process.env.UZINA_CHANNEL_ALLOWED_IDS?.trim();
  const projectId = process.env.UZINA_CHANNEL_PROJECT_ID?.trim();

  if (!secret || !allowedChannelsRaw || !projectId) {
    return NextResponse.json(
      {
        error:
          "UZINA_CHANNEL_WEBHOOK_SECRET, UZINA_CHANNEL_ALLOWED_IDS ou UZINA_CHANNEL_PROJECT_ID não configurados.",
      },
      { status: 503 }
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CHANNEL_BODY_BYTES) {
    return NextResponse.json(
      { error: "Payload do canal excede 256KB." },
      { status: 413 }
    );
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_CHANNEL_BODY_BYTES) {
    return NextResponse.json(
      { error: "Payload do canal excede 256KB." },
      { status: 413 }
    );
  }

  const signatureHeader =
    request.headers.get("x-telegram-bot-api-secret-token") ??
    request.headers.get("x-slack-signature") ??
    request.headers.get("x-uzina-signature-256");
  const timestampHeader = request.headers.get("x-slack-request-timestamp");

  if (
    !verifyChannelWebhookSignature({
      platform,
      rawBody,
      signingSecret: secret,
      signatureHeader,
      timestampHeader,
    })
  ) {
    return NextResponse.json(
      { error: "Assinatura de webhook de canal ausente ou inválida." },
      { status: 401 }
    );
  }

  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsedEvent = ChannelWebhookEventSchema.safeParse(bodyJson);
  if (!parsedEvent.success) {
    return NextResponse.json(
      { error: "Evento de canal inválido.", details: parsedEvent.error.issues },
      { status: 400 }
    );
  }

  const eventMs = Date.parse(parsedEvent.data.timestamp);
  if (
    !Number.isFinite(eventMs) ||
    Math.abs(Date.now() - eventMs) > 15 * 60 * 1000
  ) {
    return NextResponse.json(
      { error: "Timestamp fora da janela anti-replay (15 minutos)." },
      { status: 401 }
    );
  }

  const replayKey = `${controllerId}:${platform}:${parsedEvent.data.eventId}`;
  if (!replayGuard.checkAndMark(replayKey)) {
    return NextResponse.json(
      { error: `Evento duplicado bloqueado: ${parsedEvent.data.eventId}` },
      { status: 409 }
    );
  }

  const allowedExternalChannelIds = allowedChannelsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const routed = routeSelfHostedChannelWebhook({
    controllerId,
    binding: {
      id: `binding-${controllerId}-${platform}`,
      platform,
      projectId,
      allowedExternalChannelIds,
      enabled: true,
      hasBotToken: true,
      hasSigningSecret: true,
    },
    event: parsedEvent.data,
  });

  return NextResponse.json(routed, { status: 200 });
}
