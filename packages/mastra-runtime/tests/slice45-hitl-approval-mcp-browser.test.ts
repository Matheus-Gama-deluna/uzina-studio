import crypto from "node:crypto";
import {
  clients,
  decisions,
  deliverables,
  ensureDefaultOrgAndInternalClient,
  getDb,
  mcpServers,
  projects,
} from "@uzina/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMastraRuntime,
  createProjectMcpClientScoped,
  createProjectMcpServerScoped,
  createUzinaReadOnlyMcpServer,
  deleteProjectMcpServerScoped,
  handleUzinaMcpJsonRpcRequest,
  listProjectMcpServersScoped,
  resolveUzinaToolCategory,
  runAgentBrowserVisualEvidence,
  updateProjectMcpServerScoped,
  type AgentBrowserLike,
} from "../src/index.js";

describe("Slice 45.1 — HITL Tool Approval, @mastra/mcp & @mastra/agent-browser", () => {
  const masterKey = crypto.randomBytes(32);
  let dbCtx: Awaited<ReturnType<typeof getDb>>;
  let orgId = "";
  let otherOrgId = "";
  let projectId = "";
  let deliverableId = "";

  beforeAll(async () => {
    dbCtx = await getDb({ dataDir: ":memory:" });
    const seeded = await ensureDefaultOrgAndInternalClient(dbCtx.db);
    orgId = seeded.organizationId;

    const [proj] = await dbCtx.db
      .insert(projects)
      .values({
        clientId: seeded.internalClientId,
        name: "Projeto Slice 45 MCP",
        slug: `proj-s45-${Date.now()}`,
      })
      .returning();
    projectId = proj!.id;

    const [deliv] = await dbCtx.db
      .insert(deliverables)
      .values({
        projectId,
        title: "Entregável HITL Approval",
        description: "Testa decisão tool_call_approval sem mastraRunId",
        status: "building",
      })
      .returning();
    deliverableId = deliv!.id;

    // Segunda organização para validar isolamento multi-tenant (anti-IDOR)
    otherOrgId = crypto.randomUUID();
    const { organizations } = await import("@uzina/db");
    await dbCtx.db.insert(organizations).values({
      id: otherOrgId,
      name: "Org Isolada 45",
      slug: `org-isolada-${Date.now()}`,
    });
    await dbCtx.db.insert(clients).values({
      id: crypto.randomUUID(),
      organizationId: otherOrgId,
      name: "Cliente Isolado",
      slug: `cli-isolado-${Date.now()}`,
    });
  });

  afterAll(async () => {
    await dbCtx.close();
  });

  it.each([
    ["mcp_github_list_issues", "mcp"],
    ["write_file", "edit"],
    ["stitch_generate_screen", "edit"],
    ["run_tests", "execute"],
    ["browser_snapshot", "execute"],
    ["read_project_file", "read"],
    ["qmd_search", "read"],
    ["unknown_custom_helper", "other"],
  ] as const)(
    "resolveUzinaToolCategory mapeia '%s' para '%s'",
    (toolName, expected) => {
      expect(resolveUzinaToolCategory(toolName)).toBe(expected);
    }
  );

  it("CRUD mcp_servers criptografa authHeader com AES-256-GCM, mascara preview e bloqueia IDOR", async () => {
    const created = await createProjectMcpServerScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      masterKey,
      input: {
        name: "context7-docs",
        transport: "streamable_http",
        url: "https://mcp.example.com/sse",
        args: [],
        authHeader: "Bearer super-secret-mcp-token-999",
        requireToolApproval: true,
        enabled: true,
        allowedRoles: ["owner", "admin", "developer"],
      },
    });

    expect(created.hasAuthHeader).toBe(true);
    expect(created.authHeaderPreview).not.toContain("super-secret-mcp-token-999");
    expect(created.allowedHosts).toEqual(["mcp.example.com"]);

    const [dbRow] = await dbCtx.db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.id, created.id));
    expect(dbRow?.encryptedAuthHeader).not.toContain("super-secret-mcp-token-999");
    expect(dbRow?.encryptedAuthHeader?.startsWith("v1:")).toBe(true);

    const list = await listProjectMcpServersScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
    });
    expect(list.some((s) => s.id === created.id)).toBe(true);

    // Anti-IDOR: outra organização não pode listar, atualizar ou deletar
    await expect(
      listProjectMcpServersScoped(dbCtx.db, {
        organizationId: otherOrgId,
        projectId,
      })
    ).rejects.toThrowError(/não encontrado/);
    await expect(
      updateProjectMcpServerScoped(dbCtx.db, {
        organizationId: otherOrgId,
        projectId,
        serverId: created.id,
        masterKey,
        input: { enabled: false },
      })
    ).rejects.toThrowError(/não encontrado/);
    await expect(
      deleteProjectMcpServerScoped(dbCtx.db, {
        organizationId: otherOrgId,
        projectId,
        serverId: created.id,
      })
    ).rejects.toThrowError(/não encontrado/);

    // Impede redirecionar authHeader salvo para outra URL sem reinformar credencial
    await expect(
      updateProjectMcpServerScoped(dbCtx.db, {
        organizationId: orgId,
        projectId,
        serverId: created.id,
        masterKey,
        input: { url: "https://evil.example.com/mcp" },
      })
    ).rejects.toThrowError(/redirecionar authHeader/i);

    const updated = await updateProjectMcpServerScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      serverId: created.id,
      masterKey,
      input: { requireToolApproval: false },
    });
    expect(updated.requireToolApproval).toBe(false);

    // Validação anti-SSRF via Zod
    await expect(
      createProjectMcpServerScoped(dbCtx.db, {
        organizationId: orgId,
        projectId,
        masterKey,
        input: {
          name: "ssrf-local",
          transport: "streamable_http",
          url: "http://127.0.0.1:8080/mcp",
          args: [],
          requireToolApproval: true,
          enabled: true,
          allowedRoles: ["owner"],
        },
      })
    ).rejects.toThrowError(/anti-SSRF/i);

    const del = await deleteProjectMcpServerScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      serverId: created.id,
    });
    expect(del).toEqual({ deleted: true, id: created.id });
  });

  it("createProjectMcpClientScoped filtra por allowedRoles e isola env stdio", async () => {
    const srv = await createProjectMcpServerScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      masterKey,
      input: {
        name: "local-npx-helper",
        transport: "stdio",
        command: "npx",
        args: ["-y", "example-mcp"],
        requireToolApproval: true,
        enabled: true,
        allowedRoles: ["owner", "developer"],
      },
    });

    const auditorClient = await createProjectMcpClientScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      actorRole: "auditor",
      masterKey,
    });
    expect(auditorClient.serversCount).toBe(0);
    expect(auditorClient.skippedServers[0]?.name).toBe("local-npx-helper");

    const devClient = await createProjectMcpClientScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      actorRole: "developer",
      masterKey,
    });
    expect(devClient.serversCount).toBe(1);
    expect(devClient.serverNames).toEqual(["local-npx-helper"]);
    expect(devClient.requireToolApprovalMap["local-npx-helper"]).toBe(true);
    await devClient.disconnect();

    await deleteProjectMcpServerScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      serverId: srv.id,
    });
  });

  it("createUzinaReadOnlyMcpServer + handleUzinaMcpJsonRpcRequest lista e executa tools escopadas", async () => {
    const { server } = createUzinaReadOnlyMcpServer({
      db: dbCtx.db,
      organizationId: orgId,
      projectId,
      actorRole: "auditor",
    });
    expect(server.id).toBe("uzina-studio-readonly");

    const listRes = await handleUzinaMcpJsonRpcRequest({
      db: dbCtx.db,
      organizationId: orgId,
      actorRole: "auditor",
      requestPayload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        projectId,
      },
    });
    const tools = (listRes.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      "search_qmd_memories",
      "read_project_deliverables",
      "read_deliverable_evidence_and_diff",
    ]);

    const callRes = await handleUzinaMcpJsonRpcRequest({
      db: dbCtx.db,
      organizationId: orgId,
      actorRole: "auditor",
      requestPayload: {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        projectId,
        params: {
          name: "read_project_deliverables",
          arguments: { projectId },
        },
      },
    });
    const structured = (
      callRes.result as { structuredContent: { items: Array<{ id: string }> } }
    ).structuredContent;
    expect(structured.items.some((d) => d.id === deliverableId)).toBe(true);

    // Outra organização não enxerga o projeto via MCP
    await expect(
      handleUzinaMcpJsonRpcRequest({
        db: dbCtx.db,
        organizationId: otherOrgId,
        actorRole: "owner",
        requestPayload: {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          projectId,
          params: {
            name: "read_project_deliverables",
            arguments: { projectId },
          },
        },
      })
    ).rejects.toThrowError(/não encontrado/);
  });

  it("resolveDecision aprova decisão tool_call_approval pendente sem exigir mastraRunId", async () => {
    const decisionId = crypto.randomUUID();
    await dbCtx.db.insert(decisions).values({
      id: decisionId,
      deliverableId,
      mastraStepId: "tool_call_approval",
      decisionType: "tool_call_approval",
      summary: "Aprovação para write_file em src/app.ts",
      payloadJson: {
        toolCallId: "tc-001",
        toolName: "write_file",
        category: "edit",
        sanitizedArgsSummary: "{\"path\":\"src/app.ts\"}",
      },
      status: "pending",
    });

    const runtime = await createMastraRuntime({
      db: dbCtx.db,
      dataDir: ":memory:",
    });

    const resolved = await runtime.resolveDecision({
      decisionId,
      organizationId: orgId,
      actorRole: "owner",
      input: { status: "approved", humanFeedback: "Pode gravar." },
    });

    expect(resolved.decision.status).toBe("approved");
    const [row] = await dbCtx.db
      .select()
      .from(decisions)
      .where(eq(decisions.id, decisionId));
    expect(row?.status).toBe("approved");

    // Re-resolução deve retornar 409 DECISION_ALREADY_RESOLVED
    await expect(
      runtime.resolveDecision({
        decisionId,
        organizationId: orgId,
        actorRole: "owner",
        input: { status: "rejected", humanFeedback: "Tarde demais" },
      })
    ).rejects.toThrowError(/DECISION_ALREADY_RESOLVED|já resolvida/i);

    // Anti-IDOR em resolveDecision
    await expect(
      runtime.resolveDecision({
        decisionId,
        organizationId: otherOrgId,
        actorRole: "owner",
        input: { status: "approved" },
      })
    ).rejects.toThrowError(/não encontrada/);
  });

  it("runAgentBrowserVisualEvidence aplica cookies sem vazar valores e faz fallback se Chromium ausente", async () => {
    let capturedCookies: Array<{ name: string; value: string }> = [];
    const fakeBrowser: AgentBrowserLike = {
      async ensureReady() {},
      async setCookies(cookies) {
        capturedCookies = cookies;
      },
      async goto(input) {
        return { success: true, url: input.url, title: "Uzina Studio Preview" };
      },
      async snapshot() {
        return {
          success: true,
          snapshot: "@e1 button 'Aprovar'",
          elementCount: 1,
        };
      },
      async screenshot() {
        return { base64: "iVBORw0KGgoAAAANSUhEUg==" };
      },
      async closeBrowser() {
        return { success: true };
      },
    };

    const res = await runAgentBrowserVisualEvidence({
      previewUrl: "http://127.0.0.1:3000/app/studio",
      cookies: [
        {
          name: "better-auth.session_token",
          value: "secret-cookie-value-12345",
          domain: "127.0.0.1",
        },
      ],
      browserFactory: () => fakeBrowser,
    });

    expect(res.executed).toBe(true);
    expect(res.status).toBe("passed");
    expect(res.cookiesAppliedCount).toBe(1);
    expect(capturedCookies[0]?.value).toBe("secret-cookie-value-12345");
    expect(JSON.stringify(res)).not.toContain("secret-cookie-value-12345");

    const brokenRes = await runAgentBrowserVisualEvidence({
      previewUrl: "http://127.0.0.1:3000/app/studio",
      browserFactory: () => ({
        async goto() {
          throw new Error("Executable doesn't exist");
        },
        async snapshot() {
          return {};
        },
        async screenshot() {
          return {};
        },
      }),
    });
    expect(brokenRes.executed).toBe(false);
    expect(brokenRes.status).toBe("skipped_missing_binary");
  });
});
