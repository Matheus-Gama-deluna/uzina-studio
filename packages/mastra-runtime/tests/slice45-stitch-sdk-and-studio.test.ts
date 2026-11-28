import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractW3CDesignTokens, encryptSecret } from "@uzina/core";
import {
  clients,
  ensureDefaultOrgAndInternalClient,
  getDb,
  organizations,
  projects,
  providerProfiles,
} from "@uzina/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createRoleSpecializedToolsMap,
  generateStitchScreensScoped,
  readPrototypeImageScoped,
  selectRoleSpecializedTools,
  syncStitchDesignSystemScoped,
  syncStitchMcpScreensScoped,
  testProviderLlmConnectionScoped,
  type StitchClientFactory,
} from "../src/index.js";

const TINY_VALID_PNG_B64 = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("IHDR-fake-png-payload-for-slice-45-test"),
]).toString("base64");

describe("Slice 45.2 — @google/stitch-sdk, Estúdio Visual, Tools & Vault", () => {
  const masterKey = crypto.randomBytes(32);
  let dbCtx: Awaited<ReturnType<typeof getDb>>;
  let orgId = "";
  let otherOrgId = "";
  let projectId = "";
  let tempDataDir = "";

  beforeAll(async () => {
    dbCtx = await getDb({ dataDir: ":memory:" });
    const seeded = await ensureDefaultOrgAndInternalClient(dbCtx.db);
    orgId = seeded.organizationId;

    const [proj] = await dbCtx.db
      .insert(projects)
      .values({
        clientId: seeded.internalClientId,
        name: "Projeto Stitch Studio 45",
        slug: `proj-stitch-${Date.now()}`,
      })
      .returning();
    projectId = proj!.id;

    otherOrgId = crypto.randomUUID();
    await dbCtx.db.insert(organizations).values({
      id: otherOrgId,
      name: "Org Isolada Stitch",
      slug: `org-stitch-isolada-${Date.now()}`,
    });
    await dbCtx.db.insert(clients).values({
      id: crypto.randomUUID(),
      organizationId: otherOrgId,
      name: "Cliente Isolado Stitch",
      slug: `cli-stitch-isolado-${Date.now()}`,
    });

    tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "uzina-s45-stitch-"));
  });

  afterAll(async () => {
    await dbCtx.close();
    try {
      fs.rmSync(tempDataDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 50,
      });
    } catch {
      // Ignora lock transitório no Windows
    }
  });

  it("gera protótipo e variantes via StitchClientFactory, sanitiza XSS e salva PNG fora de public/", async () => {
    const encryptedKey = encryptSecret({
      plaintext: "AIzaSy-stitch-test-key-9999",
      masterKey,
      organizationId: orgId,
      providerType: "google_stitch",
    });

    await dbCtx.db.insert(providerProfiles).values({
      organizationId: orgId,
      name: "Google Stitch Principal",
      providerType: "google_stitch",
      baseUrl: "https://stitch.googleapis.com/mcp",
      encryptedApiKey: encryptedKey,
      keyPreview: "AIza...9999",
      roleBindingsJson: {},
      isDefault: false,
    });

    const mockFactory: StitchClientFactory = () => ({
      async listScreens() {
        return [];
      },
      async generateScreens(req) {
        return Array.from({ length: req.variantsCount }, (_, idx) => ({
          id: `scr-${idx + 1}`,
          title: `Tela ${idx + 1}`,
          async getHtml() {
            return `<main class="p-4 bg-slate-900"><h1>Painel ${idx + 1}</h1><script>alert('xss')</script><img src="x"onerror="evil()" /><svg/onload=evil() /><a href="javascript:alert(1)">Link</a></main>`;
          },
          async getImage() {
            return `data:image/png;base64,${TINY_VALID_PNG_B64}`;
          },
        }));
      },
      async editScreen(req) {
        return {
          id: req.screenId,
          title: "Tela Editada",
          async getHtml() {
            return `<main class="p-6"><h1>Editada: ${req.feedback}</h1></main>`;
          },
          async getImage() {
            return `data:image/png;base64,${TINY_VALID_PNG_B64}`;
          },
        };
      },
      async syncDesignSystem() {
        return { designMd: "# DESIGN.md\nSincronizado.", summary: "ok" };
      },
      async close() {},
    });

    const res = await generateStitchScreensScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      masterKey,
      dataDir: tempDataDir,
      extractTokens: extractW3CDesignTokens,
      clientFactory: mockFactory,
      input: {
        prompt: "Dashboard executivo de métricas",
        device: "DESKTOP",
        model: "GEMINI_3_FLASH",
        variantsCount: 2,
      },
    });

    expect(res.status).toBe("ok");
    expect(res.fallbackUsed).toBe(false);
    expect(res.generatedPrototypes).toHaveLength(2);
    const firstProto = res.generatedPrototypes![0]!;
    expect(firstProto.source).toBe("stitch_sdk");
    expect(firstProto.screenshotUrl).toBe(`/api/prototypes/${firstProto.id}/image`);
    expect(res.screens[0]!.html).not.toContain("<script>");
    expect(res.screens[0]!.html).not.toContain("onerror=");
    expect(res.screens[0]!.html).not.toContain("onload=");
    expect(res.screens[0]!.html).not.toContain("javascript:");

    // Verifica também o HTML persistido em disco fora de public/
    const persistedHtml = fs.readFileSync(
      path.join(tempDataDir, "uploads", "prototypes", `${firstProto.id}.html`),
      "utf8"
    );
    expect(persistedHtml).not.toContain("onerror=");
    expect(persistedHtml).not.toContain("javascript:");

    // PNG salvo em tempDataDir/uploads/prototypes/<id>.png e servido via readPrototypeImageScoped
    const img = await readPrototypeImageScoped(dbCtx.db, {
      organizationId: orgId,
      prototypeId: firstProto.id,
      dataDir: tempDataDir,
    });
    expect(img.pngBuffer.subarray(0, 4).toString("hex")).toBe("89504e47");

    // Anti-IDOR na leitura da imagem
    await expect(
      readPrototypeImageScoped(dbCtx.db, {
        organizationId: otherOrgId,
        prototypeId: firstProto.id,
        dataDir: tempDataDir,
      })
    ).rejects.toThrowError(/não encontrado/);

    // Edit screen via syncStitchMcpScreensScoped
    const edited = await syncStitchMcpScreensScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      masterKey,
      dataDir: tempDataDir,
      clientFactory: mockFactory,
      input: {
        action: "edit_screen",
        screenId: "scr-1",
        feedback: "Aumentar contraste dos cards",
      },
    });
    expect(edited.status).toBe("ok");
    expect(edited.fallbackUsed).toBe(false);
    expect(edited.importedPrototype?.source).toBe("stitch_sdk");
  });

  it("aciona fallback LLM automático quando Stitch falha (429) e bloqueia SSRF em syncDesignSystem", async () => {
    const failingFactory: StitchClientFactory = () => ({
      async listScreens() {
        return [];
      },
      async generateScreens() {
        throw new Error("429 Too Many Requests");
      },
      async editScreen() {
        return null;
      },
      async syncDesignSystem() {
        return {};
      },
      async close() {},
    });

    const res = await generateStitchScreensScoped(dbCtx.db, {
      organizationId: orgId,
      projectId,
      masterKey,
      dataDir: tempDataDir,
      extractTokens: extractW3CDesignTokens,
      clientFactory: failingFactory,
      llmFallback: async ({ title }) => ({
        title,
        html: '<main class="p-4"><h1>Fallback Resiliente</h1></main>',
      }),
      input: {
        prompt: "Tela de checkout mobile",
        device: "MOBILE",
        model: "GEMINI_3_FLASH",
        variantsCount: 1,
      },
    });

    expect(res.status).toBe("ok");
    expect(res.fallbackUsed).toBe(true);
    expect(res.importedPrototype?.source).toBe("llm_fallback");

    await expect(
      syncStitchDesignSystemScoped(dbCtx.db, {
        organizationId: orgId,
        projectId,
        masterKey,
        input: {
          sourceUrl: "http://127.0.0.1:8080/internal",
          syncToDesignMd: true,
        },
      })
    ).rejects.toThrowError(/anti-SSRF/i);
  });

  it("testProviderLlmConnectionScoped valida google_stitch (200 ok vs 401 rejeitado)", async () => {
    let capturedUrl = "";
    let capturedApiKeyHeader = "";
    const okRes = await testProviderLlmConnectionScoped(dbCtx.db, {
      organizationId: orgId,
      masterKey,
      request: {
        providerType: "google_stitch",
        baseUrl: "https://stitch.googleapis.com/mcp",
        apiKey: "AIzaSy-test-ping-valid",
      },
      fetchImpl: async (url, init) => {
        capturedUrl = String(url);
        const hdrs = init?.headers as Record<string, string> | undefined;
        capturedApiKeyHeader = hdrs?.["X-Goog-Api-Key"] ?? "";
        return new Response(JSON.stringify({ result: {} }), { status: 200 });
      },
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.providerType).toBe("google_stitch");
    expect(capturedUrl).toBe("https://stitch.googleapis.com/mcp");
    expect(capturedApiKeyHeader).toBe("AIzaSy-test-ping-valid");

    const badRes = await testProviderLlmConnectionScoped(dbCtx.db, {
      organizationId: orgId,
      masterKey,
      request: {
        providerType: "google_stitch",
        baseUrl: "https://stitch.googleapis.com/mcp",
        apiKey: "AIzaSy-test-ping-invalid",
      },
      fetchImpl: async () => new Response("Unauthorized", { status: 401 }),
    });
    expect(badRes.ok).toBe(false);
    expect(badRes.error).toContain("401");
  });

  it("selectRoleSpecializedTools expõe as 4 tools Stitch ao ux_designer (developer) e oculta para auditor", () => {
    const allTools = createRoleSpecializedToolsMap({
      db: dbCtx.db,
      masterKey,
      dataDir: tempDataDir,
    });

    const devUxTools = selectRoleSpecializedTools({
      allTools,
      role: "ux_designer",
      actorRole: "developer",
    });
    expect(Object.keys(devUxTools)).toEqual(
      expect.arrayContaining([
        "stitch_generate_screen",
        "stitch_generate_variants",
        "stitch_edit_screen",
        "stitch_sync_design_system",
      ])
    );

    const auditorUxTools = selectRoleSpecializedTools({
      allTools,
      role: "ux_designer",
      actorRole: "auditor",
    });
    expect(Object.keys(auditorUxTools)).not.toContain("stitch_generate_screen");
  });
});
