import { z } from "zod";
import { OrgRoleSchema } from "./enums.js";
import { HttpUrlSchema, isPrivateOrLoopbackUrl } from "./errors.js";

export const ALLOWED_MCP_STDIO_COMMANDS = [
  "npx",
  "node",
  "uvx",
  "python",
  "python3",
  "docker",
] as const;

const SafeMcpStdioArgSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(
    (arg) => !/[;&|`$<>]|\.\.[/\\]/.test(arg),
    "Argumento stdio contém caracteres ou traversal não permitidos."
  );

export const McpTransportSchema = z.enum(["streamable_http", "stdio"]);
export type McpTransport = z.infer<typeof McpTransportSchema>;

export const McpServerPublicSchema = z
  .object({
    id: z.uuid(),
    organizationId: z.uuid(),
    projectId: z.uuid(),
    name: z.string().trim().min(1).max(120),
    transport: McpTransportSchema,
    url: HttpUrlSchema.nullable(),
    command: z.string().trim().min(1).max(120).nullable(),
    args: z.array(z.string()).default([]),
    hasAuthHeader: z.boolean(),
    authHeaderPreview: z.string().max(48).nullable(),
    allowedHosts: z.array(z.string()).default([]),
    requireToolApproval: z.boolean(),
    enabled: z.boolean(),
    allowedRoles: z.array(OrgRoleSchema).min(1),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export type McpServerPublic = z.infer<typeof McpServerPublicSchema>;

export const McpServerListResponseSchema = z
  .object({
    items: z.array(McpServerPublicSchema),
  })
  .strict();
export type McpServerListResponse = z.infer<typeof McpServerListResponseSchema>;

export const CreateMcpServerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-zA-Z0-9._-]+$/, "Nome do servidor MCP deve usar apenas [a-zA-Z0-9._-]."),
    transport: McpTransportSchema,
    url: HttpUrlSchema.nullable().optional(),
    command: z.string().trim().min(1).max(120).nullable().optional(),
    args: z.array(SafeMcpStdioArgSchema).max(20).default([]),
    authHeader: z.string().trim().min(1).max(1024).optional(),
    allowedHosts: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
    requireToolApproval: z.boolean().default(true),
    enabled: z.boolean().default(true),
    allowedRoles: z
      .array(OrgRoleSchema)
      .min(1)
      .default(["owner", "admin", "developer"]),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.transport === "streamable_http") {
      if (!val.url) {
        ctx.addIssue({
          code: "custom",
          path: ["url"],
          message: "url é obrigatória para transporte streamable_http.",
        });
      } else if (isPrivateOrLoopbackUrl(val.url)) {
        ctx.addIssue({
          code: "custom",
          path: ["url"],
          message:
            "URL privada ou loopback bloqueada para servidor MCP remoto (anti-SSRF).",
        });
      }
      if (val.command) {
        ctx.addIssue({
          code: "custom",
          path: ["command"],
          message: "command não deve ser informado em transporte streamable_http.",
        });
      }
    } else {
      if (!val.command) {
        ctx.addIssue({
          code: "custom",
          path: ["command"],
          message: "command é obrigatório para transporte stdio.",
        });
      } else if (
        !ALLOWED_MCP_STDIO_COMMANDS.includes(
          val.command as (typeof ALLOWED_MCP_STDIO_COMMANDS)[number]
        )
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["command"],
          message: `Comando stdio '${val.command}' fora da allowlist permitida (${ALLOWED_MCP_STDIO_COMMANDS.join(", ")}).`,
        });
      }
      if (val.url) {
        ctx.addIssue({
          code: "custom",
          path: ["url"],
          message: "url não deve ser informada em transporte stdio.",
        });
      }
    }
  });
export type CreateMcpServerInput = z.infer<typeof CreateMcpServerSchema>;

export const UpdateMcpServerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-zA-Z0-9._-]+$/)
      .optional(),
    url: HttpUrlSchema.nullable().optional(),
    authHeader: z.string().trim().min(1).max(1024).nullable().optional(),
    allowedHosts: z.array(z.string().trim().min(1).max(200)).min(1).max(20).optional(),
    requireToolApproval: z.boolean().optional(),
    enabled: z.boolean().optional(),
    allowedRoles: z.array(OrgRoleSchema).min(1).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.url && isPrivateOrLoopbackUrl(val.url)) {
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message:
          "URL privada ou loopback bloqueada para servidor MCP remoto (anti-SSRF).",
      });
    }
  });
export type UpdateMcpServerInput = z.infer<typeof UpdateMcpServerSchema>;

export const McpJsonRpcRequestSchema = z
  .object({
    jsonrpc: z.literal("2.0").default("2.0"),
    id: z.union([z.string(), z.number(), z.null()]).optional(),
    method: z.enum(["initialize", "tools/list", "tools/call", "ping"]),
    projectId: z.uuid().optional(),
    params: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type McpJsonRpcRequest = z.infer<typeof McpJsonRpcRequestSchema>;
