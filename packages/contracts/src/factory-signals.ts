import { z } from "zod";

export const FactoryWebhookSeveritySchema = z.enum([
  "low",
  "medium",
  "high",
  "critical",
]);
export type FactoryWebhookSeverity = z.infer<
  typeof FactoryWebhookSeveritySchema
>;

export const FactoryWebhookSignalSchema = z
  .object({
    deliveryId: z.string().trim().min(1).max(160),
    eventType: z.string().trim().min(1).max(100),
    repository: z.string().trim().min(1).max(200),
    authorLogin: z.string().trim().min(1).max(120),
    labels: z.array(z.string().trim().min(1).max(80)).default([]),
    severity: FactoryWebhookSeveritySchema.default("medium"),
    title: z.string().trim().min(1).max(300),
    body: z.string().max(20_000).default(""),
    receivedAt: z.iso.datetime(),
    signatureVerified: z.boolean().default(false),
  })
  .strict();
export type FactoryWebhookSignal = z.infer<typeof FactoryWebhookSignalSchema>;

export const TriageRuleActionSchema = z.enum([
  "auto_plan",
  "needs_clarification",
  "reject",
]);
export type TriageRuleAction = z.infer<typeof TriageRuleActionSchema>;

export const TriageRuleSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(160),
    trustedAuthors: z.array(z.string().trim().min(1).max(120)).default([]),
    requiredLabels: z.array(z.string().trim().min(1).max(80)).default([]),
    blockedLabels: z.array(z.string().trim().min(1).max(80)).default([]),
    minSeverity: FactoryWebhookSeveritySchema.optional(),
    action: TriageRuleActionSchema,
    priority: z.number().int().min(0).max(1000).default(100),
  })
  .strict();
export type TriageRule = z.infer<typeof TriageRuleSchema>;

export const TriageEvaluationResultSchema = z
  .object({
    action: TriageRuleActionSchema,
    matchedRuleId: z.string().trim().min(1).max(100).nullable(),
    reason: z.string().trim().min(1).max(500),
    deliveryId: z.string().trim().min(1).max(160),
  })
  .strict();
export type TriageEvaluationResult = z.infer<
  typeof TriageEvaluationResultSchema
>;

export const ScheduledMaintenanceKindSchema = z.enum([
  "entropy",
  "harness_audit",
  "appsec_scan",
]);
export type ScheduledMaintenanceKind = z.infer<
  typeof ScheduledMaintenanceKindSchema
>;

export const ScheduledMaintenanceConfigSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    kind: ScheduledMaintenanceKindSchema,
    cron: z.string().trim().min(5).max(80),
    enabled: z.boolean().default(true),
    projectId: z.uuid().nullable().default(null),
  })
  .strict();
export type ScheduledMaintenanceConfig = z.infer<
  typeof ScheduledMaintenanceConfigSchema
>;

export const HarnessAuditDecisionSchema = z.enum([
  "accept_draft",
  "reject_regression",
  "no_candidate",
]);
export type HarnessAuditDecision = z.infer<typeof HarnessAuditDecisionSchema>;

export const HarnessAuditReportSchema = z
  .object({
    projectId: z.uuid().nullable(),
    executedAt: z.iso.datetime(),
    baselineExperimentId: z.string().trim().min(1).max(160),
    candidateExperimentId: z.string().trim().min(1).max(160).nullable(),
    improved: z.boolean(),
    regressionDetected: z.boolean(),
    decision: HarnessAuditDecisionSchema,
    summary: z.string().trim().min(1).max(1000),
    comparisons: z.array(z.record(z.string(), z.unknown())).default([]),
  })
  .strict();
export type HarnessAuditReport = z.infer<typeof HarnessAuditReportSchema>;
