import { z } from "zod";
import { getDb } from "@uzina/db";
import { getFinopsTraceSummaryScoped } from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-utils";
import { READ_ROLES, requireOrgRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const QuerySchema = z
  .object({
    projectId: z.uuid().optional(),
    limit: z.number().int().min(1).max(100).default(20),
  })
  .strict();

export async function GET(request: Request) {
  const auth = await requireOrgRole(request, READ_ROLES);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const parsed = QuerySchema.safeParse({
    projectId: url.searchParams.get("projectId") ?? undefined,
    limit: rawLimit ? Number(rawLimit) : undefined,
  });

  if (!parsed.success) {
    return jsonError(400, {
      error: parsed.error.issues[0]?.message ?? "Parâmetros de traces inválidos.",
      code: "VALIDATION_ERROR",
    });
  }

  const { db } = await getDb();
  const summary = await getFinopsTraceSummaryScoped(db, {
    organizationId: auth.actor.organizationId,
    projectId: parsed.data.projectId ?? null,
    limit: parsed.data.limit,
  });
  return NextResponse.json(summary, { status: 200 });
}
