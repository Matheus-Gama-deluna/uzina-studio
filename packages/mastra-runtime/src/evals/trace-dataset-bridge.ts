import { extractTrajectoryFromTrace } from "@mastra/core/evals";
import { redactSensitiveText } from "@uzina/core";

const PII_REGEX_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, replacement: "[REDACTED_CPF]" },
  { pattern: /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, replacement: "[REDACTED_CNPJ]" },
  { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: "[REDACTED_EMAIL]" },
  { pattern: /\b(?:\d[ -]*?){13,16}\b/g, replacement: "[REDACTED_CARD]" },
];

export function redactPiiAndSecrets(
  text: string,
  knownSecrets?: readonly string[]
): string {
  let sanitized = redactSensitiveText(text, knownSecrets ?? []);
  for (const { pattern, replacement } of PII_REGEX_PATTERNS) {
    sanitized = sanitized.replace(pattern, replacement);
  }
  return sanitized;
}

export interface FailureTraceCaptureInput {
  datasetName: string;
  failureKind: "stuck_alert" | "verifier_rejection" | "hitl_rejection";
  deliverableId: string;
  actorRole: string;
  reason: string;
  spans?: unknown[];
  knownSecrets?: readonly string[];
  mastra?: {
    datasets?: {
      get?: (input: { name: string }) => Promise<{
        addItem?: (item: {
          input: unknown;
          groundTruth?: unknown;
          metadata?: Record<string, unknown>;
        }) => Promise<unknown>;
      } | null>;
      create?: (input: { name: string; description?: string }) => Promise<{
        addItem?: (item: {
          input: unknown;
          groundTruth?: unknown;
          metadata?: Record<string, unknown>;
        }) => Promise<unknown>;
      }>;
    };
  };
}

export async function captureFailureTraceToDatasetScoped(
  params: FailureTraceCaptureInput
): Promise<{
  captured: boolean;
  persistedToMastraDataset: boolean;
  sanitizedReason: string;
  trajectoryStepsCount: number;
}> {
  const sanitizedReason = redactPiiAndSecrets(params.reason, params.knownSecrets);
  let trajectory: unknown = null;
  let trajectoryStepsCount = 0;

  if (Array.isArray(params.spans) && params.spans.length > 0) {
    try {
      const extracted = extractTrajectoryFromTrace(
        params.spans as Parameters<typeof extractTrajectoryFromTrace>[0]
      );
      trajectory = JSON.parse(
        redactPiiAndSecrets(JSON.stringify(extracted), params.knownSecrets)
      );
      if (
        extracted &&
        typeof extracted === "object" &&
        "steps" in extracted &&
        Array.isArray((extracted as { steps?: unknown[] }).steps)
      ) {
        trajectoryStepsCount = (extracted as { steps: unknown[] }).steps.length;
      }
    } catch {
      trajectory = null;
    }
  }

  let persistedToMastraDataset = false;
  if (params.mastra?.datasets) {
    try {
      let dataset =
        (await params.mastra.datasets.get?.({ name: params.datasetName })) ?? null;
      if (!dataset && params.mastra.datasets.create) {
        dataset = await params.mastra.datasets.create({
          name: params.datasetName,
          description: "Uzina Studio failure-driven trajectory regression dataset",
        });
      }
      if (dataset?.addItem) {
        await dataset.addItem({
          input: {
            deliverableId: params.deliverableId,
            actorRole: params.actorRole,
            failureKind: params.failureKind,
            reason: sanitizedReason,
          },
          groundTruth: { expectedPass: true, trajectory },
          metadata: {
            failureKind: params.failureKind,
            deliverableId: params.deliverableId,
          },
        });
        persistedToMastraDataset = true;
      }
    } catch {
      persistedToMastraDataset = false;
    }
  }

  return {
    captured: true,
    persistedToMastraDataset,
    sanitizedReason,
    trajectoryStepsCount,
  };
}
