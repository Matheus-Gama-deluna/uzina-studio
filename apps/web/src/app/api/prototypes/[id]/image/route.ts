import { getDb } from "@uzina/db";
import {
  WorkflowRuntimeError,
  readPrototypeImageScoped,
} from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { isUuid, jsonError } from "@/lib/api-utils";
import { READ_ROLES, requireOrgRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await requireOrgRole(request, READ_ROLES);
  if (!auth.ok) return auth.response;

  const { id: prototypeId } = await context.params;
  if (!isUuid(prototypeId)) {
    return jsonError(400, {
      error: "ID de protótipo inválido.",
      code: "INVALID_UUID",
    });
  }

  const { db } = await getDb();
  try {
    const img = await readPrototypeImageScoped(db, {
      organizationId: auth.actor.organizationId,
      prototypeId,
    });

    return new NextResponse(new Uint8Array(img.pngBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof WorkflowRuntimeError) {
      return jsonError(err.statusCode, { error: err.message, code: err.code });
    }
    throw err;
  }
}
