import { A2ATaskDispatchRequestSchema } from "@uzina/contracts";
import { getDb } from "@uzina/db";
import {
  A2ATenantScopeError,
  dispatchUzinaA2ATaskScoped,
} from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-utils";
import { WORKSPACE_WRITE_ROLES, requireOrgRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_AGENT_IDS = new Set([
  "orchestrator",
  "software_architect",
  "ux_designer",
  "tech_lead",
  "qa_appsec",
  "product_discovery",
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string }> }
) {
  const auth = await requireOrgRole(request, WORKSPACE_WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { agentId } = await context.params;
  if (!ALLOWED_AGENT_IDS.has(agentId)) {
    return jsonError(404, {
      error: `Agente A2A '${agentId}' não encontrado.`,
      code: "NOT_FOUND",
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError(400, {
      error: "Corpo JSON inválido.",
      code: "INVALID_JSON",
    });
  }

  const parsed = A2ATaskDispatchRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(400, {
      error: parsed.error.issues[0]?.message ?? "Payload A2A inválido.",
      code: "VALIDATION_ERROR",
    });
  }

  const { db } = await getDb();
  try {
    const result = await dispatchUzinaA2ATaskScoped(db, {
      agentId,
      organizationId: auth.actor.organizationId,
      request: parsed.data,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof A2ATenantScopeError) {
      return jsonError(404, {
        error: err.message,
        code: "NOT_FOUND",
      });
    }
    throw err;
  }
}
