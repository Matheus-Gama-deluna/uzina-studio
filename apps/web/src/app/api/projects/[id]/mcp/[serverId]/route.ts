import { UpdateMcpServerSchema } from "@uzina/contracts";
import { getDb } from "@uzina/db";
import {
  WorkflowRuntimeError,
  deleteProjectMcpServerScoped,
  updateProjectMcpServerScoped,
} from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { isUuid, jsonError, parseJsonBody } from "@/lib/api-utils";
import { VAULT_WRITE_ROLES, requireOrgRole } from "@/lib/rbac";
import { getServerMasterKey } from "@/lib/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; serverId: string }> }
): Promise<Response> {
  const auth = await requireOrgRole(request, VAULT_WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id: projectId, serverId } = await context.params;
  if (!isUuid(projectId) || !isUuid(serverId)) {
    return jsonError(400, {
      error: "ID de projeto ou servidor MCP inválido.",
      code: "INVALID_UUID",
    });
  }

  const body = await parseJsonBody(request, UpdateMcpServerSchema);
  if (!body.ok) return body.response;

  const { db } = await getDb();
  try {
    const updated = await updateProjectMcpServerScoped(db, {
      organizationId: auth.actor.organizationId,
      projectId,
      serverId,
      masterKey: getServerMasterKey(),
      input: body.data,
    });
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    if (err instanceof WorkflowRuntimeError) {
      return jsonError(err.statusCode, { error: err.message, code: err.code });
    }
    throw err;
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; serverId: string }> }
): Promise<Response> {
  const auth = await requireOrgRole(request, VAULT_WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id: projectId, serverId } = await context.params;
  if (!isUuid(projectId) || !isUuid(serverId)) {
    return jsonError(400, {
      error: "ID de projeto ou servidor MCP inválido.",
      code: "INVALID_UUID",
    });
  }

  const { db } = await getDb();
  try {
    const res = await deleteProjectMcpServerScoped(db, {
      organizationId: auth.actor.organizationId,
      projectId,
      serverId,
    });
    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    if (err instanceof WorkflowRuntimeError) {
      return jsonError(err.statusCode, { error: err.message, code: err.code });
    }
    throw err;
  }
}
