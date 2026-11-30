import { z } from "zod";

export const ALLOWED_ACP_COMMANDS = [
  "opencode",
  "claude",
  "codex",
  "gemini",
  "cline",
] as const;

export const AllowedAcpCommandSchema = z.enum(ALLOWED_ACP_COMMANDS);
export type AllowedAcpCommand = z.infer<typeof AllowedAcpCommandSchema>;

export const AcpRunnerProfileSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    command: AllowedAcpCommandSchema,
    args: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(240)
          .refine(
            (arg) => !/[;&|`$<>()\\"'%\r\n\0]/.test(arg),
            "Argumentos ACP não podem conter metacaracteres de shell."
          )
      )
      .max(24)
      .default([]),
    timeoutMs: z.number().int().min(1_000).max(600_000).default(120_000),
    requirePermissionBridge: z.boolean().default(true),
    persistSession: z.boolean().default(true),
  })
  .strict();
export type AcpRunnerProfile = z.infer<typeof AcpRunnerProfileSchema>;

export const ChannelPlatformSchema = z.enum([
  "slack",
  "telegram",
  "discord",
  "teams",
]);
export type ChannelPlatform = z.infer<typeof ChannelPlatformSchema>;

export const ChannelBindingSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    platform: ChannelPlatformSchema,
    projectId: z.uuid(),
    allowedExternalChannelIds: z
      .array(z.string().trim().min(1).max(120))
      .min(1),
    enabled: z.boolean().default(true),
    hasBotToken: z.boolean().default(false),
    hasSigningSecret: z.boolean().default(false),
  })
  .strict();
export type ChannelBinding = z.infer<typeof ChannelBindingSchema>;

export const ChannelWebhookEventSchema = z
  .object({
    eventId: z.string().trim().min(1).max(160),
    externalChannelId: z.string().trim().min(1).max(120),
    externalUserId: z.string().trim().min(1).max(120),
    text: z.string().trim().min(1).max(16_000),
    timestamp: z.iso.datetime(),
  })
  .strict();
export type ChannelWebhookEvent = z.infer<typeof ChannelWebhookEventSchema>;

export const ChannelWebhookResponseSchema = z
  .object({
    accepted: z.boolean(),
    platform: ChannelPlatformSchema,
    controllerId: z.string().trim().min(1).max(120),
    eventId: z.string().trim().min(1).max(160),
    externalChannelId: z.string().trim().min(1).max(120),
    routedAction: z.enum(["queued_to_session", "ignored_unlisted_channel"]),
  })
  .strict();
export type ChannelWebhookResponse = z.infer<
  typeof ChannelWebhookResponseSchema
>;
