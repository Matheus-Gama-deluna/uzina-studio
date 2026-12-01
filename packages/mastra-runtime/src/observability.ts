import {
  MastraStorageExporter,
  Observability,
  SensitiveDataFilter,
} from "@mastra/observability";
import {
  TraceSummaryResponseSchema,
  type TraceFeedbackRating,
  type TraceSummaryResponse,
} from "@uzina/contracts";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  clients,
  deliverables,
  executionEvents,
  projects,
  type UzinaDb,
} from "@uzina/db";

const DEFAULT_SENSITIVE_FIELDS = [
  "apiKey",
  "encryptedApiKey",
  "masterKey",
  "authorization",
  "x-api-key",
  "x-goog-api-key",
  "password",
  "token",
  "secret",
  "cookie",
  "authHeader",
  "cpf",
  "cnpj",
];

export function createUzinaObservabilityConfig(options?: {
  retainStorageExporterOnPlatform?: boolean;
  extraSensitiveFields?: string[];
}): Observability {
  const sensitiveFields = Array.from(
    new Set([...DEFAULT_SENSITIVE_FIELDS, ...(options?.extraSensitiveFields ?? [])])
  );

  return new Observability({
    configs: {
      uzina: {
        serviceName: "uzina-studio",
        // Gotcha #2: mantém MastraStorageExporter ativo mesmo quando MASTRA_DEPLOYMENT_ID estiver setado
        retainStorageExporterOnPlatform:
          options?.retainStorageExporterOnPlatform ?? true,
        exporters: [
          new MastraStorageExporter({
            strategy: "auto",
          }),
        ],
        spanOutputProcessors: [
          new SensitiveDataFilter({
            sensitiveFields,
            redactionStyle: "full",
          }),
        ],
      },
    },
  });
}

export function mapDecisionStatusToFeedbackScore(
  status: TraceFeedbackRating
): number {
  if (status === "approved") return 1;
  if (status === "changes_requested") return 0.5;
  return 0;
}

interface ObservabilityWithFeedback {
  addFeedback: (input: {
    traceId: string;
    feedback: {
      score?: number;
      comment?: string;
      metadata?: Record<string, unknown>;
    };
  }) => Promise<unknown>;
}

function hasAddFeedback(value: unknown): value is ObservabilityWithFeedback {
  return (
    typeof value === "object" &&
    value !== null &&
    "addFeedback" in value &&
    typeof (value as { addFeedback?: unknown }).addFeedback === "function"
  );
}

export async function recordDecisionObservabilityFeedback(params: {
  mastra?: {
    observability?: unknown;
  };
  traceId?: string | null;
  decisionStatus: TraceFeedbackRating;
  humanFeedback?: string | null;
  actorRole?: string;
}): Promise<{ recorded: boolean; score: number }> {
  const score = mapDecisionStatusToFeedbackScore(params.decisionStatus);
  const obs = params.mastra?.observability;
  if (!params.traceId || !hasAddFeedback(obs)) {
    return { recorded: false, score };
  }

  try {
    await obs.addFeedback({
      traceId: params.traceId,
      feedback: {
        score,
        comment: params.humanFeedback ?? params.decisionStatus,
        metadata: {
          decisionStatus: params.decisionStatus,
          actorRole: params.actorRole ?? "operator",
        },
      },
    });
    return { recorded: true, score };
  } catch {
    return { recorded: false, score };
  }
}

export async function getFinopsTraceSummaryScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId?: string | null;
    limit?: number;
  }
): Promise<TraceSummaryResponse> {
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  const scopedDeliverables = await db
    .select({ id: deliverables.id })
    .from(deliverables)
    .innerJoin(projects, eq(deliverables.projectId, projects.id))
    .innerJoin(clients, eq(projects.clientId, clients.id))
    .where(
      params.projectId
        ? and(
            eq(clients.organizationId, params.organizationId),
            eq(projects.id, params.projectId)
          )
        : eq(clients.organizationId, params.organizationId)
    );

  const deliverableIds = scopedDeliverables.map((d) => d.id);
  if (deliverableIds.length === 0) {
    return TraceSummaryResponseSchema.parse({
      organizationId: params.organizationId,
      projectId: params.projectId ?? null,
      totalTraces: 0,
      feedbackCount: 0,
      averageFeedbackScore: null,
      recentTraces: [],
      experiments: [],
    });
  }

  const eventRows = await db
    .select()
    .from(executionEvents)
    .where(inArray(executionEvents.deliverableId, deliverableIds))
    .orderBy(desc(executionEvents.createdAt))
    .limit(limit * 3);

  const feedbackByDeliverable = new Map<string, number>();
  for (const ev of eventRows) {
    const payload =
      ev.payloadJson && typeof ev.payloadJson === "object"
        ? (ev.payloadJson as Record<string, unknown>)
        : null;
    if (
      ev.deliverableId &&
      payload &&
      typeof payload.feedbackScore === "number" &&
      !feedbackByDeliverable.has(ev.deliverableId)
    ) {
      feedbackByDeliverable.set(ev.deliverableId, payload.feedbackScore);
    }
  }

  const llmEvents = eventRows
    .filter((ev) => ev.eventType === "token_usage" || ev.eventType === "stage_change")
    .slice(0, limit);

  const recentTraces = llmEvents.map((row) => {
    const payload =
      row.payloadJson && typeof row.payloadJson === "object"
        ? (row.payloadJson as Record<string, unknown>)
        : {};
    const inputTokens =
      typeof payload.inputTokens === "number" ? payload.inputTokens : 0;
    const outputTokens =
      typeof payload.outputTokens === "number" ? payload.outputTokens : 0;
    const costUsd =
      typeof payload.estimatedCostUsd === "number"
        ? payload.estimatedCostUsd
        : 0;
    const latencyMs =
      typeof payload.durationMs === "number"
        ? Math.max(0, Math.round(payload.durationMs))
        : 0;
    const traceId =
      typeof payload.traceId === "string" && payload.traceId.length > 0
        ? payload.traceId
        : `trace-${row.id}`;
    const feedbackScore =
      typeof payload.feedbackScore === "number"
        ? payload.feedbackScore
        : row.deliverableId
          ? (feedbackByDeliverable.get(row.deliverableId) ?? null)
          : null;

    return {
      traceId,
      deliverableId: row.deliverableId ?? null,
      stage: row.stage,
      actorRole: row.actorRole,
      status: typeof payload.status === "string" ? payload.status : "ok",
      latencyMs,
      totalTokens: Math.max(0, Math.round(inputTokens + outputTokens)),
      estimatedCostUsd: Math.max(0, costUsd),
      feedbackScore,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt),
    };
  });

  const scored = recentTraces
    .map((t) => t.feedbackScore)
    .filter((s): s is number => typeof s === "number");
  const averageFeedbackScore =
    scored.length > 0
      ? Number((scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(4))
      : null;

  return TraceSummaryResponseSchema.parse({
    organizationId: params.organizationId,
    projectId: params.projectId ?? null,
    totalTraces: recentTraces.length,
    feedbackCount: scored.length,
    averageFeedbackScore,
    recentTraces,
    experiments: [],
  });
}
