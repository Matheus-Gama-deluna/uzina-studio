import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Stitch, StitchToolClient } from "@google/stitch-sdk";
import {
  DEFAULT_GOOGLE_STITCH_BASE_URL,
  StitchDesignSystemSyncSchema,
  StitchEditScreenRequestSchema,
  StitchGenerateScreenRequestSchema,
  StitchMcpScreenSchema,
  StitchMcpSyncResponseSchema,
  isAllowedStitchApiBaseUrl,
  isPrivateOrLoopbackUrl,
  type DesignPrototype,
  type StitchDesignSystemSync,
  type StitchEditScreenRequest,
  type StitchGenerateScreenRequest,
  type StitchMcpScreen,
  type StitchMcpSyncResponse,
} from "@uzina/contracts";
import {
  assertPathInsideWorkspace,
  decryptSecret,
  parseMasterKeyBuffer,
  redactSensitiveText,
  sanitizePrototypeHtml,
} from "@uzina/core";
import {
  clients,
  deliverables,
  designAssets,
  designPrototypes,
  projectRepositories,
  projects,
  providerProfiles,
  resolveDataDir,
  type UzinaDb,
} from "@uzina/db";
import { and, desc, eq } from "drizzle-orm";
import { WorkflowRuntimeError } from "./errors.js";

const STITCH_SDK_TIMEOUT_MS = 240_000;
const MAX_STITCH_IMAGE_BYTES = 5 * 1024 * 1024;
const PNG_MAGIC_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

export interface StitchRemoteScreenLike {
  id: string;
  title?: string;
  getHtml(): Promise<string>;
  getImage(): Promise<string>;
  edit?(
    prompt: string,
    deviceType?: "DESKTOP" | "MOBILE" | "TABLET",
    modelId?: "GEMINI_3_PRO" | "GEMINI_3_FLASH"
  ): Promise<StitchRemoteScreenLike>;
  variants?(
    prompt: string,
    variantOptions: { variantCount: number },
    deviceType?: "DESKTOP" | "MOBILE" | "TABLET",
    modelId?: "GEMINI_3_PRO" | "GEMINI_3_FLASH"
  ): Promise<StitchRemoteScreenLike[]>;
}

export interface StitchClientHandle {
  listScreens(projectTitle?: string): Promise<StitchRemoteScreenLike[]>;
  generateScreens(params: {
    projectTitle: string;
    prompt: string;
    device: "DESKTOP" | "MOBILE" | "TABLET";
    model: "GEMINI_3_PRO" | "GEMINI_3_FLASH";
    variantsCount: number;
  }): Promise<StitchRemoteScreenLike[]>;
  editScreen(params: {
    screenId: string;
    feedback: string;
    device: "DESKTOP" | "MOBILE" | "TABLET";
    model: "GEMINI_3_PRO" | "GEMINI_3_FLASH";
  }): Promise<StitchRemoteScreenLike | null>;
  syncDesignSystem(params: {
    designMdContent: string;
    sourceUrl?: string;
  }): Promise<{ designMd?: string; summary?: string }>;
  close(): Promise<void>;
}

export type StitchClientFactory = (params: {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
}) => Promise<StitchClientHandle> | StitchClientHandle;

export type StitchLlmFallbackGenerator = (params: {
  projectId: string;
  organizationId: string;
  prompt: string;
  title?: string;
  device: "DESKTOP" | "MOBILE" | "TABLET";
}) => Promise<{ title: string; html: string }>;

function toMasterKeyBuffer(raw?: Buffer | string | null): Buffer | null {
  if (!raw) return null;
  if (Buffer.isBuffer(raw)) return raw;
  return parseMasterKeyBuffer(raw);
}

export function resolvePrototypesUploadsDir(dataDir?: string): string {
  const base = dataDir ?? resolveDataDir();
  if (base === ":memory:") {
    return path.resolve(os.tmpdir(), "uzina-memory-prototypes");
  }
  return path.resolve(base, "uploads", "prototypes");
}

export async function resolveOrganizationStitchApiKey(
  db: UzinaDb,
  params: { organizationId: string; masterKey?: Buffer | string | null }
): Promise<{ apiKey: string | null; baseUrl: string }> {
  const profiles = await db
    .select()
    .from(providerProfiles)
    .where(
      and(
        eq(providerProfiles.organizationId, params.organizationId),
        eq(providerProfiles.providerType, "google_stitch")
      )
    )
    .orderBy(desc(providerProfiles.isDefault), desc(providerProfiles.updatedAt))
    .limit(1);

  const profile = profiles[0];
  if (profile?.encryptedApiKey) {
    const mk = toMasterKeyBuffer(params.masterKey);
    if (mk) {
      try {
        const decrypted = decryptSecret({
          encrypted: profile.encryptedApiKey,
          masterKey: mk,
          organizationId: params.organizationId,
          providerType: "google_stitch",
        });
        if (decrypted && decrypted.trim().length > 0) {
          const baseUrl =
            profile.baseUrl && isAllowedStitchApiBaseUrl(profile.baseUrl)
              ? profile.baseUrl
              : DEFAULT_GOOGLE_STITCH_BASE_URL;
          return { apiKey: decrypted.trim(), baseUrl };
        }
      } catch {
        // Fallback controlado para env se descriptografia falhar
      }
    }
  }

  const envKey = process.env.STITCH_API_KEY?.trim() || null;
  return {
    apiKey: envKey,
    baseUrl: DEFAULT_GOOGLE_STITCH_BASE_URL,
  };
}

export function createDefaultStitchClient(params: {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
}): StitchClientHandle {
  const baseUrl =
    params.baseUrl && isAllowedStitchApiBaseUrl(params.baseUrl)
      ? params.baseUrl
      : DEFAULT_GOOGLE_STITCH_BASE_URL;

  const client = new StitchToolClient({
    apiKey: params.apiKey,
    baseUrl,
    timeout: params.timeoutMs ?? STITCH_SDK_TIMEOUT_MS,
  });
  const sdk = new Stitch(client);

  const wrapScreen = (
    screen: Awaited<ReturnType<ReturnType<Stitch["project"]>["screens"]>>[number]
  ): StitchRemoteScreenLike => ({
    id: screen.id,
    title:
      typeof (screen.data as { title?: unknown } | undefined)?.title === "string"
        ? ((screen.data as { title?: string }).title ?? screen.id)
        : screen.id,
    getHtml: () => screen.getHtml(),
    getImage: () => screen.getImage(),
    edit: async (prompt, device, model) =>
      wrapScreen(await screen.edit(prompt, device, model)),
    variants: async (prompt, opts, device, model) => {
      const list = await screen.variants(prompt, opts, device, model);
      return list.map(wrapScreen);
    },
  });

  return {
    async listScreens() {
      const projectsList = await sdk.projects();
      const firstProj = projectsList[0];
      if (!firstProj) return [];
      const screens = await firstProj.screens();
      return screens.map(wrapScreen);
    },
    async generateScreens(req) {
      const proj = await sdk.createProject(req.projectTitle);
      const primary = await proj.generate(req.prompt, req.device, req.model);
      if (req.variantsCount > 1) {
        const variants = await primary.variants(
          req.prompt,
          { variantCount: req.variantsCount },
          req.device,
          req.model
        );
        return variants.length > 0 ? variants.map(wrapScreen) : [wrapScreen(primary)];
      }
      return [wrapScreen(primary)];
    },
    async editScreen(req) {
      const projectsList = await sdk.projects();
      for (const proj of projectsList) {
        const screens = await proj.screens();
        const found = screens.find((s) => s.id === req.screenId);
        if (found) {
          const edited = await found.edit(req.feedback, req.device, req.model);
          return wrapScreen(edited);
        }
      }
      return null;
    },
    async syncDesignSystem(req) {
      if (req.sourceUrl && isPrivateOrLoopbackUrl(req.sourceUrl)) {
        throw new WorkflowRuntimeError({
          statusCode: 400,
          code: "INVALID_WORKFLOW_INPUT",
          message: "URL de origem bloqueada pela política anti-SSRF.",
        });
      }
      const res = await client.callTool<Record<string, unknown>>(
        "create_design_system_from_design_md",
        {
          designMd: req.designMdContent,
          ...(req.sourceUrl ? { sourceUrl: req.sourceUrl } : {}),
        }
      );
      return {
        designMd:
          typeof res?.designMd === "string" ? res.designMd : req.designMdContent,
        summary: "Design System sincronizado com Google Stitch.",
      };
    },
    async close() {
      await client.close();
    },
  };
}

async function resolveScreenPngBuffer(
  imageRef: string | null | undefined,
  fetchImpl: typeof fetch = fetch
): Promise<Buffer | null> {
  if (!imageRef || !imageRef.trim()) return null;
  const trimmed = imageRef.trim();

  let buf: Buffer | null = null;
  if (trimmed.startsWith("data:image/png;base64,")) {
    const b64 = trimmed.slice("data:image/png;base64,".length);
    buf = Buffer.from(b64, "base64");
  } else if (trimmed.startsWith("https://")) {
    if (isPrivateOrLoopbackUrl(trimmed)) {
      return null;
    }
    const res = await fetchImpl(trimmed, {
      method: "GET",
      redirect: "error",
    }).catch(() => null);
    if (res?.ok) {
      const contentLenHeader = res.headers.get("content-length");
      const declaredLen = contentLenHeader ? Number(contentLenHeader) : 0;
      if (Number.isFinite(declaredLen) && declaredLen > MAX_STITCH_IMAGE_BYTES) {
        return null;
      }
      const ab = await res.arrayBuffer();
      buf = Buffer.from(ab);
    }
  } else if (/^[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length > 32) {
    buf = Buffer.from(trimmed, "base64");
  }

  if (!buf || buf.length === 0 || buf.length > MAX_STITCH_IMAGE_BYTES) {
    return null;
  }
  if (!buf.subarray(0, 4).equals(PNG_MAGIC_BYTES)) {
    return null;
  }
  return buf;
}

async function assertScopedProjectWithRepo(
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

  const [repo] = await db
    .select({ localPath: projectRepositories.localPath })
    .from(projectRepositories)
    .where(eq(projectRepositories.projectId, projectId))
    .limit(1);

  return { project: row, localPath: repo?.localPath ?? null };
}

async function assertDeliverableInProject(
  db: UzinaDb,
  projectId: string,
  deliverableId: string | null | undefined
): Promise<void> {
  if (!deliverableId) return;
  const [row] = await db
    .select({ id: deliverables.id })
    .from(deliverables)
    .where(
      and(
        eq(deliverables.id, deliverableId),
        eq(deliverables.projectId, projectId)
      )
    )
    .limit(1);
  if (!row) {
    throw new WorkflowRuntimeError({
      statusCode: 404,
      code: "DELIVERABLE_NOT_FOUND",
      message: `Entregável '${deliverableId}' não encontrado neste projeto.`,
    });
  }
}

async function persistStitchPrototypeRecord(
  db: UzinaDb,
  params: {
    projectId: string;
    deliverableId?: string | null;
    title: string;
    source: "stitch_sdk" | "llm_fallback" | "stitch_mcp";
    rawHtml: string;
    pngBuffer?: Buffer | null;
    dataDir?: string;
    extractTokens: (html: string) => typeof designPrototypes.$inferInsert.tokensJson;
  }
): Promise<DesignPrototype> {
  const id = crypto.randomUUID();
  const safeTitle = redactSensitiveText(params.title);
  const safeHtml = sanitizePrototypeHtml(redactSensitiveText(params.rawHtml));
  const tokensJson = params.extractTokens(safeHtml);

  const storageDir = resolvePrototypesUploadsDir(params.dataDir);
  fs.mkdirSync(storageDir, { recursive: true });
  const htmlFileName = `${id}.html`;
  const absHtml = assertPathInsideWorkspace(storageDir, htmlFileName);
  fs.writeFileSync(absHtml, safeHtml, "utf8");

  let screenshotFileName: string | null = null;
  if (params.pngBuffer && params.pngBuffer.length > 0) {
    screenshotFileName = `${id}.png`;
    const absPng = assertPathInsideWorkspace(storageDir, screenshotFileName);
    fs.writeFileSync(absPng, params.pngBuffer);
  }

  const [inserted] = await db
    .insert(designPrototypes)
    .values({
      id,
      projectId: params.projectId,
      deliverableId: params.deliverableId ?? null,
      level: 3,
      source: params.source,
      title: safeTitle,
      htmlStoragePath: htmlFileName,
      screenshotStoragePath: screenshotFileName,
      tokensJson,
      wireframeMermaid: null,
      approved: false,
      handoffPath: null,
    })
    .returning();

  const row = inserted!;
  return {
    id: row.id,
    projectId: row.projectId,
    deliverableId: row.deliverableId ?? null,
    level: row.level,
    source: row.source,
    title: row.title,
    previewUrl: `/api/prototypes/${row.id}/preview`,
    screenshotUrl: row.screenshotStoragePath
      ? `/api/prototypes/${row.id}/image`
      : null,
    tokensJson: row.tokensJson,
    wireframeMermaid: row.wireframeMermaid ?? null,
    approved: row.approved,
    handoffPath: row.handoffPath ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function buildDefaultFallbackHtml(title: string, prompt: string, device: string): string {
  const safePrompt = redactSensitiveText(prompt).replace(/[<>&]/g, "");
  const safeTitle = redactSensitiveText(title).replace(/[<>&]/g, "");
  return `<main class="p-6 space-y-4 bg-slate-950 text-slate-100 rounded-xl border border-slate-800"><header class="flex items-center justify-between"><h1 class="text-lg font-semibold">${safeTitle}</h1><span class="text-xs px-2 py-1 rounded bg-slate-800">${device}</span></header><p class="text-sm text-slate-300">${safePrompt}</p><section class="grid grid-cols-1 md:grid-cols-2 gap-3"><article class="p-4 rounded-lg bg-slate-900 border border-slate-800">Bloco Principal</article><article class="p-4 rounded-lg bg-slate-900 border border-slate-800">Resumo de Ações</article></section></main>`;
}

export async function listStitchRemoteScreensScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    masterKey?: Buffer | string | null;
    clientFactory?: StitchClientFactory;
  }
): Promise<{ status: "ok" | "unavailable"; detail: string; screens: StitchMcpScreen[] }> {
  await assertScopedProjectWithRepo(db, params.organizationId, params.projectId);
  const { apiKey, baseUrl } = await resolveOrganizationStitchApiKey(db, {
    organizationId: params.organizationId,
    masterKey: params.masterKey,
  });

  if (!apiKey) {
    return {
      status: "unavailable",
      detail:
        "Credencial google_stitch ausente no Cofre AES-256-GCM (ou STITCH_API_KEY); use a geração via fallback LLM ou importação HTML.",
      screens: [],
    };
  }

  const factory = params.clientFactory ?? createDefaultStitchClient;
  const handle = await factory({ apiKey, baseUrl });
  try {
    const rawScreens = await handle.listScreens();
    const screens: StitchMcpScreen[] = [];
    for (const s of rawScreens.slice(0, 10)) {
      const html = await s.getHtml().catch(() => "");
      const sanitized = sanitizePrototypeHtml(redactSensitiveText(html || "<main />"));
      screens.push(
        StitchMcpScreenSchema.parse({
          id: s.id,
          title: s.title ?? s.id,
          html: sanitized,
          viewport: "responsive",
        })
      );
    }
    return {
      status: "ok",
      detail: `${screens.length} tela(s) sincronizada(s) via @google/stitch-sdk.`,
      screens,
    };
  } catch (err) {
    const rawMsg =
      err instanceof Error ? err.message : "Falha ao consultar Stitch SDK.";
    return {
      status: "unavailable",
      detail: redactSensitiveText(rawMsg, [apiKey]),
      screens: [],
    };
  } finally {
    await handle.close().catch(() => undefined);
  }
}

export async function generateStitchScreensScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    masterKey?: Buffer | string | null;
    input: StitchGenerateScreenRequest;
    clientFactory?: StitchClientFactory;
    llmFallback?: StitchLlmFallbackGenerator;
    extractTokens: (html: string) => typeof designPrototypes.$inferInsert.tokensJson;
    dataDir?: string;
    fetchImpl?: typeof fetch;
  }
): Promise<StitchMcpSyncResponse> {
  const { project } = await assertScopedProjectWithRepo(
    db,
    params.organizationId,
    params.projectId
  );
  const parsed = StitchGenerateScreenRequestSchema.parse(params.input);
  await assertDeliverableInProject(db, params.projectId, parsed.deliverableId);
  const { apiKey, baseUrl } = await resolveOrganizationStitchApiKey(db, {
    organizationId: params.organizationId,
    masterKey: params.masterKey,
  });

  const baseTitle = parsed.title ?? `${project.name} — Protótipo`;

  if (apiKey) {
    const factory = params.clientFactory ?? createDefaultStitchClient;
    let handle: StitchClientHandle | null = null;
    try {
      handle = await factory({ apiKey, baseUrl });
      const remoteScreens = await handle.generateScreens({
        projectTitle: project.name,
        prompt: parsed.prompt,
        device: parsed.device,
        model: parsed.model,
        variantsCount: parsed.variantsCount,
      });

      const generatedPrototypes: DesignPrototype[] = [];
      const screensDto: StitchMcpScreen[] = [];
      for (let i = 0; i < remoteScreens.length; i += 1) {
        const scr = remoteScreens[i]!;
        const rawHtml = await scr.getHtml();
        const imgRef = await scr.getImage().catch(() => "");
        const pngBuf = await resolveScreenPngBuffer(imgRef, params.fetchImpl);
        const variantTitle =
          remoteScreens.length > 1
            ? `${baseTitle} (Variante ${i + 1})`
            : baseTitle;

        const proto = await persistStitchPrototypeRecord(db, {
          projectId: params.projectId,
          deliverableId: parsed.deliverableId,
          title: variantTitle,
          source: "stitch_sdk",
          rawHtml,
          pngBuffer: pngBuf,
          dataDir: params.dataDir,
          extractTokens: params.extractTokens,
        });
        generatedPrototypes.push(proto);
        screensDto.push(
          StitchMcpScreenSchema.parse({
            id: scr.id,
            title: variantTitle,
            html: sanitizePrototypeHtml(redactSensitiveText(rawHtml)),
            viewport:
              parsed.device === "MOBILE"
                ? "mobile"
                : parsed.device === "DESKTOP"
                  ? "desktop"
                  : "responsive",
          })
        );
      }

      return StitchMcpSyncResponseSchema.parse({
        status: "ok",
        detail: `${generatedPrototypes.length} protótipo(s) gerado(s) via @google/stitch-sdk (${parsed.device}).`,
        screens: screensDto,
        importedPrototype: generatedPrototypes[0] ?? null,
        fallbackUsed: false,
        generatedPrototypes,
      });
    } catch {
      // Fallback resiliente para LLM (Gotcha #11: cota 429 / offline)
    } finally {
      if (handle) {
        await handle.close().catch(() => undefined);
      }
    }
  }

  const fallbackOut = params.llmFallback
    ? await params.llmFallback({
        projectId: params.projectId,
        organizationId: params.organizationId,
        prompt: parsed.prompt,
        title: baseTitle,
        device: parsed.device,
      })
    : {
        title: baseTitle,
        html: buildDefaultFallbackHtml(baseTitle, parsed.prompt, parsed.device),
      };

  const fallbackProto = await persistStitchPrototypeRecord(db, {
    projectId: params.projectId,
    deliverableId: parsed.deliverableId,
    title: fallbackOut.title,
    source: "llm_fallback",
    rawHtml: fallbackOut.html,
    dataDir: params.dataDir,
    extractTokens: params.extractTokens,
  });

  return StitchMcpSyncResponseSchema.parse({
    status: "ok",
    detail:
      "Stitch indisponível ou sem chave no cofre; protótipo gerado via fallback LLM resiliente.",
    screens: [
      {
        id: fallbackProto.id,
        title: fallbackProto.title,
        html: sanitizePrototypeHtml(redactSensitiveText(fallbackOut.html)),
        viewport:
          parsed.device === "MOBILE"
            ? "mobile"
            : parsed.device === "DESKTOP"
              ? "desktop"
              : "responsive",
      },
    ],
    importedPrototype: fallbackProto,
    fallbackUsed: true,
    generatedPrototypes: [fallbackProto],
  });
}

export async function editStitchScreenScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    masterKey?: Buffer | string | null;
    input: StitchEditScreenRequest;
    clientFactory?: StitchClientFactory;
    llmFallback?: StitchLlmFallbackGenerator;
    extractTokens: (html: string) => typeof designPrototypes.$inferInsert.tokensJson;
    dataDir?: string;
    fetchImpl?: typeof fetch;
  }
): Promise<StitchMcpSyncResponse> {
  const { project } = await assertScopedProjectWithRepo(
    db,
    params.organizationId,
    params.projectId
  );
  const parsed = StitchEditScreenRequestSchema.parse(params.input);
  const { apiKey, baseUrl } = await resolveOrganizationStitchApiKey(db, {
    organizationId: params.organizationId,
    masterKey: params.masterKey,
  });

  if (apiKey) {
    const factory = params.clientFactory ?? createDefaultStitchClient;
    let handle: StitchClientHandle | null = null;
    try {
      handle = await factory({ apiKey, baseUrl });
      const edited = await handle.editScreen({
        screenId: parsed.screenId,
        feedback: parsed.feedback,
        device: parsed.device,
        model: parsed.model,
      });
      if (edited) {
        const rawHtml = await edited.getHtml();
        const imgRef = await edited.getImage().catch(() => "");
        const pngBuf = await resolveScreenPngBuffer(imgRef, params.fetchImpl);
        const title = `${project.name} — Iteração Stitch`;
        const proto = await persistStitchPrototypeRecord(db, {
          projectId: params.projectId,
          title,
          source: "stitch_sdk",
          rawHtml,
          pngBuffer: pngBuf,
          dataDir: params.dataDir,
          extractTokens: params.extractTokens,
        });
        return StitchMcpSyncResponseSchema.parse({
          status: "ok",
          detail: "Tela editada via @google/stitch-sdk.",
          screens: [
            {
              id: edited.id,
              title,
              html: sanitizePrototypeHtml(redactSensitiveText(rawHtml)),
              viewport: "responsive",
            },
          ],
          importedPrototype: proto,
          fallbackUsed: false,
          generatedPrototypes: [proto],
        });
      }
    } catch {
      // Fallback para LLM
    } finally {
      if (handle) {
        await handle.close().catch(() => undefined);
      }
    }
  }

  const title = `${project.name} — Iteração (Fallback LLM)`;
  const fallbackOut = params.llmFallback
    ? await params.llmFallback({
        projectId: params.projectId,
        organizationId: params.organizationId,
        prompt: parsed.feedback,
        title,
        device: parsed.device,
      })
    : {
        title,
        html: buildDefaultFallbackHtml(title, parsed.feedback, parsed.device),
      };

  const proto = await persistStitchPrototypeRecord(db, {
    projectId: params.projectId,
    title: fallbackOut.title,
    source: "llm_fallback",
    rawHtml: fallbackOut.html,
    dataDir: params.dataDir,
    extractTokens: params.extractTokens,
  });

  return StitchMcpSyncResponseSchema.parse({
    status: "ok",
    detail: "Iteração gerada via fallback LLM.",
    screens: [
      {
        id: proto.id,
        title: proto.title,
        html: sanitizePrototypeHtml(redactSensitiveText(fallbackOut.html)),
        viewport: "responsive",
      },
    ],
    importedPrototype: proto,
    fallbackUsed: true,
    generatedPrototypes: [proto],
  });
}

export async function syncStitchDesignSystemScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    projectId: string;
    masterKey?: Buffer | string | null;
    input: StitchDesignSystemSync;
    clientFactory?: StitchClientFactory;
    workspaceRoot?: string;
  }
): Promise<{ status: "ok" | "unavailable"; detail: string; synced: boolean }> {
  const { localPath } = await assertScopedProjectWithRepo(
    db,
    params.organizationId,
    params.projectId
  );
  const parsed = StitchDesignSystemSyncSchema.parse(params.input);

  if (parsed.sourceUrl && isPrivateOrLoopbackUrl(parsed.sourceUrl)) {
    throw new WorkflowRuntimeError({
      statusCode: 400,
      code: "INVALID_WORKFLOW_INPUT",
      message: "URL de origem bloqueada pela política anti-SSRF.",
    });
  }

  const targetRoot = params.workspaceRoot ?? localPath ?? null;
  let designMdContent = "# DESIGN.md — Uzina Studio\n";
  if (targetRoot && fs.existsSync(/*turbopackIgnore: true*/ targetRoot)) {
    const absMd = assertPathInsideWorkspace(targetRoot, ".uzina/DESIGN.md");
    if (fs.existsSync(absMd)) {
      designMdContent = fs.readFileSync(absMd, "utf8");
    }
  }

  const { apiKey, baseUrl } = await resolveOrganizationStitchApiKey(db, {
    organizationId: params.organizationId,
    masterKey: params.masterKey,
  });

  if (!apiKey) {
    return {
      status: "unavailable",
      detail: "Credencial google_stitch ausente no Cofre AES-256-GCM.",
      synced: false,
    };
  }

  const factory = params.clientFactory ?? createDefaultStitchClient;
  const handle = await factory({ apiKey, baseUrl });
  try {
    const res = await handle.syncDesignSystem({
      designMdContent,
      sourceUrl: parsed.sourceUrl,
    });
    if (
      parsed.syncToDesignMd &&
      res.designMd &&
      targetRoot &&
      fs.existsSync(/*turbopackIgnore: true*/ targetRoot)
    ) {
      const absMd = assertPathInsideWorkspace(targetRoot, ".uzina/DESIGN.md");
      fs.mkdirSync(path.dirname(absMd), { recursive: true });
      fs.writeFileSync(absMd, res.designMd, "utf8");
    }
    await db.insert(designAssets).values({
      projectId: params.projectId,
      assetType: "design_md",
      title: "Stitch Design System Sync",
      intentionTags: ["stitch-sdk", "design-md"],
      notes: res.summary ?? "Design System sincronizado com Stitch.",
      approved: true,
    });
    return {
      status: "ok",
      detail: res.summary ?? "Design System sincronizado via @google/stitch-sdk.",
      synced: true,
    };
  } finally {
    await handle.close().catch(() => undefined);
  }
}
