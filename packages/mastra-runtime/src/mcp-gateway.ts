import crypto from "node:crypto";
import { MCPClient, MCPServer } from "@mastra/mcp";
import { createTool } from "@mastra/core/tools";
import {
  ALLOWED_MCP_STDIO_COMMANDS,
  CreateMcpServerSchema,
  EvidencePackSchema,
  McpJsonRpcRequestSchema,
  McpServerPublicSchema,
  UpdateMcpServerSchema,
  isPrivateOrLoopbackUrl,
  type CreateMcpServerInput,
  type McpJsonRpcRequest,
  type McpServerPublic,
  type OrgRole,
  type UpdateMcpServerInput,
} from "@uzina/contracts";
import {
  decryptScopedSecret,
  encryptScopedSecret,
  parseMasterKeyBuffer,
  redactSensitiveText,
} from "@uzina/core";
import {
  clients,
  deliverables,
  mcpServers,
  projects,
  securityScans,
  type UzinaDb,
} from "@uzina/db";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { WorkflowRuntimeError } from "./errors.js";
import { searchQmdScoped } from "./qmd.js";

const MCP_AAD_SCOPE = "mcp_server";

function toMasterKeyBuffer(raw?: Buffer | string | null): Buffer | null {
  if (!raw) return null;
  if (Buffer.isBuffer(raw)) return raw;
  return parseMasterKeyBuffer(raw);
}

function maskSecret(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length < 12) return "****";
  return `${trimmed.slice(0, 3)}...${trimmed.slice(-4)}`;
}

function toMcpServerPublic(
  row: typeof mcpServers.$inferSelect
): McpServerPublic {
  return McpServerPublicSchema.parse({
    id: row.id,
    organizationId: row.organizationId,
    projectId: row.projectId,
    name: row.name,
    transport: row.transport,
    url: row.url ?? null,
    command: row.command ?? null,
    args: row.argsJson ?? [],
    hasAuthHeader: Boolean(row.encryptedAuthHeader),
    authHeaderPreview: row.authHeaderPreview ?? null,
    allowedHosts: row.allowedHostsJson ?? [],
    requireToolApproval: row.requireToolApproval,
    enabled: row.enabled,
    allowedRoles: row.allowedRolesJson ?? ["owner", "admin", "developer"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

async function assertScopedProject(
  db: UzinaDb,
  organizationId: string,
  projectId: string
) {
  const [row] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .innerJoin(clients, eq(projects.clientId, clients.id))
    .where(
      and(eq(projects.id, projectId), eq(clients.organizationId, organizationId))
    )
    .limit(1);

  if (!row) {
    throw new WorkflowRuntimeError({
      statusCode: 404,
      code: "DELIVERABLE_NOT_FOUND",
      message: `Projeto '${projectId}' não encontrado na organização.`,
    });
  }
  return row;
}

export async function listProjectMcpServersScoped(
  db: UzinaDb,
  params: { organizationId: string; projectId: string }
): Promise<McpServerPublic[]> {
  await assertScopedProject(db, params.organizationId, params.projectId);
  const rows = await db
    .select()
    .from(mcpServers)
    .where(
      and(
        eq(mcpServers.organizationId, params.organizationId),
        eq(mcpServers.projectId, params.projectId)
      )
    )
    .orderBy(desc(mcpServers.createdAt));
  return rows.map(toMcpServerPublic);
}

export async function createProjectMcpServerScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    masterKey?: Buffer | string | null;
    input: CreateMcpServerInput;
  }
): Promise<McpServerPublic> {
  await assertScopedProject(db, params.organizationId, params.projectId);
  const parsed = CreateMcpServerSchema.parse(params.input);

  let encryptedAuthHeader: string | null = null;
  let authHeaderPreview: string | null = null;
  if (parsed.authHeader) {
    const mk = toMasterKeyBuffer(params.masterKey);
    if (!mk) {
      throw new WorkflowRuntimeError({
        statusCode: 500,
        code: "EXECUTION_FAILED",
        message: "Chave mestra indisponível para cifrar credencial MCP.",
      });
    }
    encryptedAuthHeader = encryptScopedSecret({
      plaintext: parsed.authHeader,
      masterKey: mk,
      organizationId: params.organizationId,
      aadScope: `${MCP_AAD_SCOPE}:${params.projectId}`,
    });
    authHeaderPreview = maskSecret(parsed.authHeader);
  }

  const derivedHosts =
    parsed.transport === "streamable_http" && parsed.url
      ? parsed.allowedHosts && parsed.allowedHosts.length > 0
        ? parsed.allowedHosts
        : [new URL(parsed.url).hostname.toLowerCase()]
      : [];

  const [inserted] = await db
    .insert(mcpServers)
    .values({
      id: crypto.randomUUID(),
      organizationId: params.organizationId,
      projectId: params.projectId,
      name: parsed.name,
      transport: parsed.transport,
      url: parsed.url ?? null,
      command: parsed.command ?? null,
      argsJson: parsed.args ?? [],
      encryptedAuthHeader,
      authHeaderPreview,
      allowedHostsJson: derivedHosts,
      requireToolApproval: parsed.requireToolApproval,
      enabled: parsed.enabled,
      allowedRolesJson: parsed.allowedRoles,
    })
    .returning();

  return toMcpServerPublic(inserted!);
}

export async function updateProjectMcpServerScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    serverId: string;
    masterKey?: Buffer | string | null;
    input: UpdateMcpServerInput;
  }
): Promise<McpServerPublic> {
  await assertScopedProject(db, params.organizationId, params.projectId);
  const parsed = UpdateMcpServerSchema.parse(params.input);

  const [existing] = await db
    .select()
    .from(mcpServers)
    .where(
      and(
        eq(mcpServers.id, params.serverId),
        eq(mcpServers.organizationId, params.organizationId),
        eq(mcpServers.projectId, params.projectId)
      )
    )
    .limit(1);

  if (!existing) {
    throw new WorkflowRuntimeError({
      statusCode: 404,
      code: "DELIVERABLE_NOT_FOUND",
      message: `Servidor MCP '${params.serverId}' não encontrado neste projeto.`,
    });
  }

  if (parsed.url !== undefined && existing.transport !== "streamable_http") {
    throw new WorkflowRuntimeError({
      statusCode: 400,
      code: "INVALID_WORKFLOW_INPUT",
      message: "url só pode ser atualizada em servidores streamable_http.",
    });
  }

  if (
    parsed.url &&
    parsed.url !== existing.url &&
    existing.encryptedAuthHeader &&
    parsed.authHeader === undefined
  ) {
    throw new WorkflowRuntimeError({
      statusCode: 400,
      code: "INVALID_WORKFLOW_INPUT",
      message:
        "Não é permitido redirecionar authHeader salvo para outra URL sem reinformar ou limpar a credencial.",
    });
  }

  let encryptedAuthHeader = existing.encryptedAuthHeader;
  let authHeaderPreview = existing.authHeaderPreview;
  if (parsed.authHeader === null) {
    encryptedAuthHeader = null;
    authHeaderPreview = null;
  } else if (typeof parsed.authHeader === "string") {
    const mk = toMasterKeyBuffer(params.masterKey);
    if (!mk) {
      throw new WorkflowRuntimeError({
        statusCode: 500,
        code: "EXECUTION_FAILED",
        message: "Chave mestra indisponível para cifrar credencial MCP.",
      });
    }
    encryptedAuthHeader = encryptScopedSecret({
      plaintext: parsed.authHeader,
      masterKey: mk,
      organizationId: params.organizationId,
      aadScope: `${MCP_AAD_SCOPE}:${params.projectId}`,
    });
    authHeaderPreview = maskSecret(parsed.authHeader);
  }

  const [updated] = await db
    .update(mcpServers)
    .set({
      ...(parsed.name !== undefined ? { name: parsed.name } : {}),
      ...(parsed.url !== undefined ? { url: parsed.url } : {}),
      ...(parsed.allowedHosts !== undefined
        ? { allowedHostsJson: parsed.allowedHosts }
        : {}),
      ...(parsed.requireToolApproval !== undefined
        ? { requireToolApproval: parsed.requireToolApproval }
        : {}),
      ...(parsed.enabled !== undefined ? { enabled: parsed.enabled } : {}),
      ...(parsed.allowedRoles !== undefined
        ? { allowedRolesJson: parsed.allowedRoles }
        : {}),
      encryptedAuthHeader,
      authHeaderPreview,
      updatedAt: new Date(),
    })
    .where(eq(mcpServers.id, existing.id))
    .returning();

  return toMcpServerPublic(updated!);
}

export async function deleteProjectMcpServerScoped(
  db: UzinaDb,
  params: { organizationId: string; projectId: string; serverId: string }
): Promise<{ deleted: true; id: string }> {
  await assertScopedProject(db, params.organizationId, params.projectId);

  const deletedRows = await db
    .delete(mcpServers)
    .where(
      and(
        eq(mcpServers.id, params.serverId),
        eq(mcpServers.organizationId, params.organizationId),
        eq(mcpServers.projectId, params.projectId)
      )
    )
    .returning();

  if (!deletedRows[0]) {
    throw new WorkflowRuntimeError({
      statusCode: 404,
      code: "DELIVERABLE_NOT_FOUND",
      message: `Servidor MCP '${params.serverId}' não encontrado.`,
    });
  }

  return { deleted: true, id: deletedRows[0].id };
}

export interface ProjectMcpClientHandle {
  client: MCPClient | null;
  serversCount: number;
  serverNames: string[];
  requireToolApprovalMap: Record<string, boolean>;
  skippedServers: Array<{ name: string; reason: string }>;
  listTools: () => Promise<Record<string, unknown>>;
  disconnect: () => Promise<void>;
}

export async function createProjectMcpClientScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    actorRole: OrgRole;
    masterKey?: Buffer | string | null;
    timeoutMs?: number;
  }
): Promise<ProjectMcpClientHandle> {
  await assertScopedProject(db, params.organizationId, params.projectId);

  const rows = await db
    .select()
    .from(mcpServers)
    .where(
      and(
        eq(mcpServers.organizationId, params.organizationId),
        eq(mcpServers.projectId, params.projectId),
        eq(mcpServers.enabled, true)
      )
    );

  const mk = toMasterKeyBuffer(params.masterKey);
  const serversMap: Record<
    string,
    | {
        url: URL;
        requestInit?: RequestInit;
        timeout?: number;
        requireToolApproval?: boolean;
      }
    | {
        command: string;
        args: string[];
        env: Record<string, string>;
        timeout?: number;
        requireToolApproval?: boolean;
      }
  > = {};

  const requireToolApprovalMap: Record<string, boolean> = {};
  const skippedServers: Array<{ name: string; reason: string }> = [];
  const timeoutMs = params.timeoutMs ?? 15_000;

  for (const row of rows) {
    const allowedRoles = row.allowedRolesJson ?? [];
    if (!allowedRoles.includes(params.actorRole)) {
      skippedServers.push({
        name: row.name,
        reason: `Papel '${params.actorRole}' sem permissão.`,
      });
      continue;
    }

    if (row.transport === "streamable_http") {
      if (!row.url || isPrivateOrLoopbackUrl(row.url)) {
        skippedServers.push({
          name: row.name,
          reason: "URL inválida ou bloqueada por política anti-SSRF.",
        });
        continue;
      }
      const parsedUrl = new URL(row.url);
      const allowedHosts = (row.allowedHostsJson ?? []).map((h) =>
        h.toLowerCase()
      );
      if (
        allowedHosts.length > 0 &&
        !allowedHosts.includes(parsedUrl.hostname.toLowerCase())
      ) {
        skippedServers.push({
          name: row.name,
          reason: `Host '${parsedUrl.hostname}' fora da allowlist allowedHosts.`,
        });
        continue;
      }

      const headers: Record<string, string> = {};
      if (row.encryptedAuthHeader) {
        if (!mk) {
          skippedServers.push({
            name: row.name,
            reason: "Chave mestra indisponível para descriptografar authHeader.",
          });
          continue;
        }
        try {
          const authHeader = decryptScopedSecret({
            encrypted: row.encryptedAuthHeader,
            masterKey: mk,
            organizationId: params.organizationId,
            aadScope: `${MCP_AAD_SCOPE}:${params.projectId}`,
          });
          headers.Authorization = authHeader;
        } catch {
          skippedServers.push({
            name: row.name,
            reason: "Falha ao descriptografar authHeader AES-256-GCM.",
          });
          continue;
        }
      }

      serversMap[row.name] = {
        url: parsedUrl,
        ...(Object.keys(headers).length > 0
          ? { requestInit: { headers } }
          : {}),
        timeout: timeoutMs,
        requireToolApproval: row.requireToolApproval,
      };
      requireToolApprovalMap[row.name] = row.requireToolApproval;
    } else if (row.transport === "stdio") {
      if (
        !row.command ||
        !ALLOWED_MCP_STDIO_COMMANDS.includes(
          row.command as (typeof ALLOWED_MCP_STDIO_COMMANDS)[number]
        )
      ) {
        skippedServers.push({
          name: row.name,
          reason: "Comando stdio fora da allowlist segura.",
        });
        continue;
      }

      // Nunca herda process.env completo (segredo zero-leak)
      serversMap[row.name] = {
        command: row.command,
        args: row.argsJson ?? [],
        env: {
          PATH: process.env.PATH ?? "",
        },
        timeout: timeoutMs,
        requireToolApproval: row.requireToolApproval,
      };
      requireToolApprovalMap[row.name] = row.requireToolApproval;
    }
  }

  const serverNames = Object.keys(serversMap);
  if (serverNames.length === 0) {
    return {
      client: null,
      serversCount: 0,
      serverNames: [],
      requireToolApprovalMap,
      skippedServers,
      listTools: async () => ({}),
      disconnect: async () => undefined,
    };
  }

  const client = new MCPClient({
    id: `uzina-mcp-${params.projectId}`,
    servers: serversMap,
    timeout: timeoutMs,
    registerProcessHooks: false,
  });

  return {
    client,
    serversCount: serverNames.length,
    serverNames,
    requireToolApprovalMap,
    skippedServers,
    listTools: async () => (await client.listTools()) as Record<string, unknown>,
    disconnect: async () => {
      await client.disconnect();
    },
  };
}

const SearchQmdInputSchema = z.object({
  query: z.string().trim().min(2).max(400),
  projectId: z.uuid().optional(),
  limit: z.number().int().min(1).max(15).default(5),
});

const ReadDeliverablesInputSchema = z.object({
  projectId: z.uuid().optional(),
  limit: z.number().int().min(1).max(30).default(15),
});

const ReadEvidenceInputSchema = z.object({
  deliverableId: z.uuid(),
});

export function createUzinaReadOnlyMcpServer(params: {
  db: UzinaDb;
  organizationId: string;
  projectId?: string;
  actorRole: OrgRole;
}) {
  const searchQmdTool = createTool({
    id: "search_qmd_memories",
    description:
      "Busca memórias arquiteturais, decisões e lições aprendidas no QMD da organização/projeto (somente leitura).",
    inputSchema: SearchQmdInputSchema,
    execute: async (inputData) => {
      const targetProjectId = inputData.projectId ?? params.projectId;
      if (targetProjectId) {
        await assertScopedProject(
          params.db,
          params.organizationId,
          targetProjectId
        );
      }
      const res = await searchQmdScoped(params.db, {
        organizationId: params.organizationId,
        request: {
          query: inputData.query,
          ...(targetProjectId ? { projectId: targetProjectId } : {}),
          limit: inputData.limit,
        },
      });
      return {
        items: res.hits.map((item) => ({
          id: item.id,
          headingPath: redactSensitiveText(item.headingPath),
          sourceType: item.sourceType,
          snippet: redactSensitiveText(item.snippet),
          scores: item.scores,
        })),
      };
    },
  });

  const readDeliverablesTool = createTool({
    id: "read_project_deliverables",
    description:
      "Lista entregáveis e status do projeto autenticado (somente leitura).",
    inputSchema: ReadDeliverablesInputSchema,
    execute: async (inputData) => {
      const targetProjectId = inputData.projectId ?? params.projectId;
      if (!targetProjectId) {
        throw new WorkflowRuntimeError({
          statusCode: 400,
          code: "INVALID_WORKFLOW_INPUT",
          message: "projectId é obrigatório para listar entregáveis.",
        });
      }
      await assertScopedProject(
        params.db,
        params.organizationId,
        targetProjectId
      );
      const rows = await params.db
        .select({
          id: deliverables.id,
          title: deliverables.title,
          status: deliverables.status,
          riskLevel: deliverables.riskLevel,
          branchName: deliverables.branchName,
          updatedAt: deliverables.updatedAt,
        })
        .from(deliverables)
        .where(eq(deliverables.projectId, targetProjectId))
        .orderBy(desc(deliverables.updatedAt))
        .limit(inputData.limit);

      return {
        items: rows.map((r) => ({
          id: r.id,
          title: redactSensitiveText(r.title),
          status: r.status,
          riskLevel: r.riskLevel,
          branchName: r.branchName,
          updatedAt: r.updatedAt.toISOString(),
        })),
      };
    },
  });

  const readEvidenceSummaryTool = createTool({
    id: "read_deliverable_evidence_and_diff",
    description:
      "Lê resumo de evidências e scans de segurança do entregável (somente leitura).",
    inputSchema: ReadEvidenceInputSchema,
    execute: async (inputData) => {
      const [row] = await params.db
        .select({
          id: deliverables.id,
          title: deliverables.title,
          status: deliverables.status,
          evidencePackJson: deliverables.evidencePackJson,
        })
        .from(deliverables)
        .innerJoin(projects, eq(deliverables.projectId, projects.id))
        .innerJoin(clients, eq(projects.clientId, clients.id))
        .where(
          and(
            eq(deliverables.id, inputData.deliverableId),
            eq(clients.organizationId, params.organizationId)
          )
        )
        .limit(1);

      if (!row) {
        throw new WorkflowRuntimeError({
          statusCode: 404,
          code: "DELIVERABLE_NOT_FOUND",
          message: "Entregável não encontrado na organização.",
        });
      }

      const [latestScan] = await params.db
        .select({
          id: securityScans.id,
          status: securityScans.status,
          summaryCountsJson: securityScans.summaryCountsJson,
        })
        .from(securityScans)
        .where(eq(securityScans.deliverableId, row.id))
        .orderBy(desc(securityScans.createdAt))
        .limit(1);

      const parsedEvidence = row.evidencePackJson
        ? EvidencePackSchema.safeParse(row.evidencePackJson)
        : null;

      return {
        deliverableId: row.id,
        title: redactSensitiveText(row.title),
        status: row.status,
        hasEvidencePack: Boolean(row.evidencePackJson),
        evidenceSummary:
          parsedEvidence && parsedEvidence.success
            ? {
                verifyPassed: parsedEvidence.data.verifyPassed,
                verifierVerdict: parsedEvidence.data.verifierVerdict,
                filesChanged: parsedEvidence.data.diffSummary.filesChanged,
              }
            : null,
        latestSecurityScan: latestScan ?? null,
      };
    },
  });

  const toolsMap = {
    search_qmd_memories: searchQmdTool,
    read_project_deliverables: readDeliverablesTool,
    read_deliverable_evidence_and_diff: readEvidenceSummaryTool,
  };

  // Apache 2.0 puro (sem fga — proibido pelo check-no-ee)
  const server = new MCPServer({
    id: "uzina-studio-readonly",
    name: "Uzina Studio Read-Only MCP",
    version: "1.0.0",
    tools: toolsMap,
    legacy: "stateless",
  });

  return {
    server,
    toolsMap,
    actorRole: params.actorRole,
  };
}

export async function handleUzinaMcpJsonRpcRequest(params: {
  db: UzinaDb;
  organizationId: string;
  actorRole: OrgRole;
  requestPayload: McpJsonRpcRequest;
}): Promise<Record<string, unknown>> {
  const parsed = McpJsonRpcRequestSchema.parse(params.requestPayload);
  const { toolsMap } = createUzinaReadOnlyMcpServer({
    db: params.db,
    organizationId: params.organizationId,
    projectId: parsed.projectId,
    actorRole: params.actorRole,
  });

  const id = parsed.id ?? null;

  if (parsed.method === "ping") {
    return { jsonrpc: "2.0", id, result: { ok: true } };
  }

  if (parsed.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-03-26",
        serverInfo: {
          name: "Uzina Studio Read-Only MCP",
          version: "1.0.0",
        },
        capabilities: {
          tools: { listChanged: false },
        },
      },
    };
  }

  if (parsed.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: Object.values(toolsMap).map((tool) => ({
          name: tool.id,
          description: tool.description,
          annotations: { readOnlyHint: true },
        })),
      },
    };
  }

  const toolName =
    parsed.params && typeof parsed.params.name === "string"
      ? parsed.params.name
      : "";
  const args =
    parsed.params &&
    parsed.params.arguments &&
    typeof parsed.params.arguments === "object"
      ? (parsed.params.arguments as Record<string, unknown>)
      : {};

  let output: unknown;
  if (toolName === "search_qmd_memories") {
    const validated = SearchQmdInputSchema.parse(args);
    output = await toolsMap.search_qmd_memories.execute!(validated, {} as never);
  } else if (toolName === "read_project_deliverables") {
    const validated = ReadDeliverablesInputSchema.parse(args);
    output = await toolsMap.read_project_deliverables.execute!(
      validated,
      {} as never
    );
  } else if (toolName === "read_deliverable_evidence_and_diff") {
    const validated = ReadEvidenceInputSchema.parse(args);
    output = await toolsMap.read_deliverable_evidence_and_diff.execute!(
      validated,
      {} as never
    );
  } else {
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: -32601,
        message: `Tool read-only '${toolName}' não encontrada.`,
      },
    };
  }

  return {
    jsonrpc: "2.0",
    id,
    result: {
      content: [{ type: "text", text: JSON.stringify(output) }],
      structuredContent: output,
    },
  };
}
