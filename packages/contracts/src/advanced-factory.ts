import { z } from "zod";
import { HttpUrlSchema } from "./errors.js";

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    clean === "localhost" ||
    clean === "0.0.0.0" ||
    clean === "::1" ||
    clean === "::" ||
    clean.endsWith(".localhost") ||
    clean.endsWith(".local") ||
    clean.startsWith("127.") ||
    clean.startsWith("0.") ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    clean.startsWith("169.254.") ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("fe80:") ||
    clean.startsWith("64:ff9b:") ||
    clean.startsWith("::ffff:") ||
    clean.startsWith("::")
  ) {
    return true;
  }
  const m100 = clean.match(/^100\.(\d+)\./);
  if (m100) {
    const oct = Number(m100[1]);
    if (oct >= 64 && oct <= 127) return true;
  }
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172) {
    const oct = Number(m172[1]);
    if (oct >= 16 && oct <= 31) return true;
  }
  return false;
}

export const RealtimeVoiceProviderSchema = z.enum([
  "google_live",
  "openai_realtime",
]);
export type RealtimeVoiceProvider = z.infer<typeof RealtimeVoiceProviderSchema>;

export const RealtimeVoiceSessionConfigSchema = z
  .object({
    provider: RealtimeVoiceProviderSchema,
    projectId: z.uuid().optional(),
    enableBargeIn: z.boolean().default(true),
    fallbackToTurnVoice: z.boolean().default(true),
    voiceName: z.string().trim().min(1).max(80).optional(),
  })
  .strict();
export type RealtimeVoiceSessionConfig = z.infer<
  typeof RealtimeVoiceSessionConfigSchema
>;

export const RealtimeVoiceSessionResponseSchema = z
  .object({
    sessionId: z.string().trim().min(1).max(160),
    provider: RealtimeVoiceProviderSchema,
    transport: z.enum(["websocket_realtime", "turn_voice_fallback"]),
    enableBargeIn: z.boolean(),
    modelId: z.string().trim().min(1).max(160),
    fallbackReason: z.string().trim().max(300).nullable(),
    createdAt: z.iso.datetime(),
  })
  .strict();
export type RealtimeVoiceSessionResponse = z.infer<
  typeof RealtimeVoiceSessionResponseSchema
>;

export const MultiRepoRoleSchema = z.enum([
  "backend",
  "frontend",
  "infra",
  "shared",
]);
export type MultiRepoRole = z.infer<typeof MultiRepoRoleSchema>;

export const MultiRepoEntrySchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(160),
    role: MultiRepoRoleSchema,
    repoPathOrUrl: z.string().trim().min(1).max(500),
    baseBranch: z.string().trim().min(1).max(120).default("main"),
  })
  .strict();
export type MultiRepoEntry = z.infer<typeof MultiRepoEntrySchema>;

export const MultiRepoProjectBindingSchema = z
  .object({
    projectId: z.uuid(),
    deliverableId: z.uuid(),
    repositories: z.array(MultiRepoEntrySchema).min(1).max(8),
  })
  .strict();
export type MultiRepoProjectBinding = z.infer<
  typeof MultiRepoProjectBindingSchema
>;

export const SpeculativeBranchRunSchema = z
  .object({
    deliverableId: z.uuid(),
    sourceThreadId: z.string().trim().min(1).max(160),
    candidateCount: z.literal(2).default(2),
    selectionPolicy: z
      .literal("verifier_score_then_tokens")
      .default("verifier_score_then_tokens"),
  })
  .strict();
export type SpeculativeBranchRun = z.infer<typeof SpeculativeBranchRunSchema>;

export const A2AAgentPeerConfigSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(160),
    url: HttpUrlSchema.refine((raw) => {
      try {
        const u = new URL(raw);
        if (u.protocol !== "https:") return false;
        if (u.username || u.password) return false;
        return !isPrivateOrLoopbackHost(u.hostname);
      } catch {
        return false;
      }
    }, "URL do peer A2A deve usar HTTPS público e não apontar para loopback/rede privada."),
    verifyAgentCard: z.literal(true).default(true),
    allowedHosts: z.array(z.string().trim().min(1).max(200)).min(1),
    timeoutMs: z.number().int().min(1_000).max(120_000).default(30_000),
  })
  .strict()
  .superRefine((val, ctx) => {
    try {
      const host = new URL(val.url).hostname.toLowerCase();
      const allowed = val.allowedHosts.map((h) => h.toLowerCase());
      if (!allowed.includes(host)) {
        ctx.addIssue({
          code: "custom",
          path: ["allowedHosts"],
          message: `Hostname '${host}' do peer A2A deve constar explicitamente em allowedHosts.`,
        });
      }
    } catch {
      // validado acima
    }
  });
export type A2AAgentPeerConfig = z.infer<typeof A2AAgentPeerConfigSchema>;

export const A2ATaskDispatchRequestSchema = z
  .object({
    taskId: z.string().trim().min(1).max(160).optional(),
    deliverableId: z.uuid().optional(),
    message: z.string().trim().min(1).max(16_000),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type A2ATaskDispatchRequest = z.infer<
  typeof A2ATaskDispatchRequestSchema
>;

export const A2ATaskDispatchResponseSchema = z
  .object({
    taskId: z.string().trim().min(1).max(160),
    agentId: z.string().trim().min(1).max(120),
    protocolVersion: z.literal("1.0"),
    state: z.enum(["submitted", "working", "completed", "failed"]),
    persistedEvent: z.boolean(),
    outputText: z.string().max(16_000),
    createdAt: z.iso.datetime(),
  })
  .strict();
export type A2ATaskDispatchResponse = z.infer<
  typeof A2ATaskDispatchResponseSchema
>;
