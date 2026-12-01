import crypto from "node:crypto";
import {
  ChannelBindingSchema,
  ChannelWebhookEventSchema,
  ChannelWebhookResponseSchema,
  type ChannelBinding,
  type ChannelPlatform,
  type ChannelWebhookEvent,
  type ChannelWebhookResponse,
} from "@uzina/contracts";

function constantTimeCompareUtf8(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, "utf8");
  const b = Buffer.from(bStr, "utf8");
  const maxLen = Math.max(a.length, b.length, 1);
  const pa = Buffer.alloc(maxLen);
  const pb = Buffer.alloc(maxLen);
  a.copy(pa);
  b.copy(pb);
  return crypto.timingSafeEqual(pa, pb) && a.length === b.length;
}

export function verifyChannelWebhookSignature(params: {
  platform: ChannelPlatform;
  rawBody: string;
  signingSecret: string;
  signatureHeader: string | null | undefined;
  timestampHeader?: string | null;
}): boolean {
  if (!params.signingSecret || !params.signatureHeader) {
    return false;
  }

  if (params.platform === "telegram") {
    return constantTimeCompareUtf8(
      params.signatureHeader.trim(),
      params.signingSecret
    );
  }

  if (params.platform === "slack" && params.timestampHeader) {
    const tsSeconds = Number(params.timestampHeader.trim());
    if (
      !Number.isFinite(tsSeconds) ||
      Math.abs(Date.now() / 1000 - tsSeconds) > 15 * 60
    ) {
      return false;
    }
    const base = `v0:${params.timestampHeader.trim()}:${params.rawBody}`;
    const expected = `v0=${crypto
      .createHmac("sha256", params.signingSecret)
      .update(base, "utf8")
      .digest("hex")}`;
    return constantTimeCompareUtf8(params.signatureHeader.trim(), expected);
  }

  const normalized = params.signatureHeader.trim().replace(/^sha256=/i, "");
  if (!/^[a-f0-9]{64}$/i.test(normalized)) {
    return false;
  }
  const expectedHex = crypto
    .createHmac("sha256", params.signingSecret)
    .update(params.rawBody, "utf8")
    .digest("hex");
  return constantTimeCompareUtf8(normalized.toLowerCase(), expectedHex.toLowerCase());
}

export class ChannelWebhookReplayGuard {
  private readonly seen = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs = 15 * 60 * 1000, maxEntries = 10_000) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  checkAndMark(eventKey: string, nowMs = Date.now()): boolean {
    for (const [key, expiresAt] of this.seen.entries()) {
      if (expiresAt <= nowMs) {
        this.seen.delete(key);
      }
    }
    const existing = this.seen.get(eventKey);
    if (existing !== undefined && existing > nowMs) {
      return false;
    }
    if (this.seen.size >= this.maxEntries) {
      const oldestKey = this.seen.keys().next().value;
      if (oldestKey !== undefined) {
        this.seen.delete(oldestKey);
      }
    }
    this.seen.set(eventKey, nowMs + this.ttlMs);
    return true;
  }
}

export function routeSelfHostedChannelWebhook(params: {
  controllerId: string;
  binding: ChannelBinding;
  event: ChannelWebhookEvent;
  onDispatchToSession?: (input: {
    controllerId: string;
    projectId: string;
    platform: ChannelPlatform;
    externalChannelId: string;
    externalUserId: string;
    text: string;
  }) => void;
}): ChannelWebhookResponse {
  const binding = ChannelBindingSchema.parse(params.binding);
  const event = ChannelWebhookEventSchema.parse(params.event);

  const isAllowed =
    binding.enabled &&
    binding.allowedExternalChannelIds.includes(event.externalChannelId);

  if (!isAllowed) {
    return ChannelWebhookResponseSchema.parse({
      accepted: false,
      platform: binding.platform,
      controllerId: params.controllerId,
      eventId: event.eventId,
      externalChannelId: event.externalChannelId,
      routedAction: "ignored_unlisted_channel",
    });
  }

  params.onDispatchToSession?.({
    controllerId: params.controllerId,
    projectId: binding.projectId,
    platform: binding.platform,
    externalChannelId: event.externalChannelId,
    externalUserId: event.externalUserId,
    text: event.text,
  });

  return ChannelWebhookResponseSchema.parse({
    accepted: true,
    platform: binding.platform,
    controllerId: params.controllerId,
    eventId: event.eventId,
    externalChannelId: event.externalChannelId,
    routedAction: "queued_to_session",
  });
}
