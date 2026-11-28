import crypto from "node:crypto";
import { TaskSignalProvider, WebhookSignalProvider } from "@mastra/core/signals";
import {
  FactoryWebhookSignalSchema,
  TriageEvaluationResultSchema,
  type FactoryWebhookSeverity,
  type FactoryWebhookSignal,
  type ScheduledMaintenanceConfig,
  type TriageEvaluationResult,
  type TriageRule,
} from "@uzina/contracts";

const SEVERITY_ORDER: Record<FactoryWebhookSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function verifyFactoryWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  secret: string;
}): boolean {
  if (!params.secret || !params.signatureHeader) {
    return false;
  }
  const normalized = params.signatureHeader.trim().replace(/^sha256=/i, "");
  if (!/^[a-f0-9]{64}$/i.test(normalized)) {
    return false;
  }
  const expectedHex = crypto
    .createHmac("sha256", params.secret)
    .update(params.rawBody, "utf8")
    .digest("hex");

  const a = Buffer.from(normalized.toLowerCase(), "hex");
  const b = Buffer.from(expectedHex.toLowerCase(), "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export class FactoryWebhookReplayGuard {
  private readonly seen = new Map<string, number>();
  private readonly ttlMs: number;

  constructor(ttlMs = 15 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  checkAndMark(deliveryId: string, nowMs = Date.now()): boolean {
    for (const [id, expiresAt] of this.seen.entries()) {
      if (expiresAt <= nowMs) {
        this.seen.delete(id);
      }
    }
    const existing = this.seen.get(deliveryId);
    if (existing !== undefined && existing > nowMs) {
      return false;
    }
    this.seen.set(deliveryId, nowMs + this.ttlMs);
    return true;
  }
}

export function evaluateTriageRules(
  rawSignal: FactoryWebhookSignal,
  rules: readonly TriageRule[]
): TriageEvaluationResult {
  const signal = FactoryWebhookSignalSchema.parse(rawSignal);
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const labelSet = new Set(signal.labels.map((l) => l.toLowerCase()));

  for (const rule of sorted) {
    if (
      rule.trustedAuthors.length > 0 &&
      !rule.trustedAuthors.some(
        (a) => a.toLowerCase() === signal.authorLogin.toLowerCase()
      )
    ) {
      continue;
    }

    if (
      rule.blockedLabels.some((lbl) => labelSet.has(lbl.toLowerCase()))
    ) {
      continue;
    }

    if (
      rule.requiredLabels.length > 0 &&
      !rule.requiredLabels.every((lbl) => labelSet.has(lbl.toLowerCase()))
    ) {
      continue;
    }

    if (
      rule.minSeverity &&
      SEVERITY_ORDER[signal.severity] < SEVERITY_ORDER[rule.minSeverity]
    ) {
      continue;
    }

    return TriageEvaluationResultSchema.parse({
      action: rule.action,
      matchedRuleId: rule.id,
      reason: `Regra '${rule.name}' aplicada para ${signal.eventType} (${signal.authorLogin}).`,
      deliveryId: signal.deliveryId,
    });
  }

  return TriageEvaluationResultSchema.parse({
    action: "needs_clarification",
    matchedRuleId: null,
    reason: "Nenhuma regra automática correspondente; encaminhado para triagem humana.",
    deliveryId: signal.deliveryId,
  });
}

export function createUzinaSignalProviders(params?: {
  webhookPath?: string;
}) {
  const webhookProvider = new WebhookSignalProvider({
    ...(params?.webhookPath ? { path: params.webhookPath } : {}),
  } as ConstructorParameters<typeof WebhookSignalProvider>[0]);

  const taskProvider = new TaskSignalProvider();

  return {
    webhookProvider,
    taskProvider,
  };
}

export async function registerUzinaMaintenanceSchedules(
  mastra: {
    schedules?: {
      register?: (input: {
        id: string;
        cron: string;
        metadata?: Record<string, unknown>;
      }) => Promise<unknown>;
    };
  },
  configs: readonly ScheduledMaintenanceConfig[]
): Promise<{ registeredIds: string[] }> {
  const registeredIds: string[] = [];
  for (const cfg of configs) {
    if (!cfg.enabled) continue;
    if (mastra.schedules?.register) {
      await mastra.schedules.register({
        id: `uzina-maint-${cfg.kind}-${cfg.id}`,
        cron: cfg.cron,
        metadata: {
          kind: cfg.kind,
          projectId: cfg.projectId,
        },
      });
    }
    registeredIds.push(cfg.id);
  }
  return { registeredIds };
}
