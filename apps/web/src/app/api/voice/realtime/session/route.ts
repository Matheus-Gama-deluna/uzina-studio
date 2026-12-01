import { RealtimeVoiceSessionConfigSchema } from "@uzina/contracts";
import { getDb } from "@uzina/db";
import { createUzinaRealtimeVoiceSessionScoped } from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-utils";
import { WORKSPACE_WRITE_ROLES, requireOrgRole } from "@/lib/rbac";
import { tryGetServerMasterKey } from "@/lib/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireOrgRole(request, WORKSPACE_WRITE_ROLES);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError(400, {
      error: "Corpo JSON inválido.",
      code: "INVALID_JSON",
    });
  }

  const parsed = RealtimeVoiceSessionConfigSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(400, {
      error:
        parsed.error.issues[0]?.message ??
        "Configuração de voz realtime inválida.",
      code: "VALIDATION_ERROR",
    });
  }

  const { db } = await getDb();
  const masterKey = tryGetServerMasterKey();

  const handle = await createUzinaRealtimeVoiceSessionScoped(db, {
    organizationId: auth.actor.organizationId,
    masterKey: masterKey ?? undefined,
    config: parsed.data,
  });

  // Nunca expõe credenciais do cofre na resposta; apenas metadados seguros da sessão
  return NextResponse.json(handle.response, { status: 200 });
}
