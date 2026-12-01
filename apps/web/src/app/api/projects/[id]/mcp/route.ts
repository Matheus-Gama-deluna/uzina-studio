import {
  CreateMcpServerSchema,
  McpServerListResponseSchema,
} from "@uzina/contracts";
import { getDb } from "@uzina/db";
import {
  WorkflowRuntimeError,
  createProjectMcpServerScoped,
  listProjectMcpServersScoped,
} from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { isUuid, jsonError, parseJsonBody } from "@/lib/api-utils";
import { READ_ROLES, VAULT_WRITE_ROLES, requireOrgRole } from "@/lib/rbac";
import { getServerMasterKey } from "@/lib/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await requireOrgRole(request, READ_ROLES);
  if (!auth.ok) return auth.response;

  const { id: projectId } = await context.params;
  if (!isUuid(projectId)) {
    return jsonError(400, {
      error: "ID de projeto inválido.",
      code: "INVALID_UUID",
    });
  }

  const { db } = await getDb();
  try {
    const items = await listProjectMcpServersScoped(db, {
      organizationId: auth.actor.organizationId,
      projectId,
    });
    return NextResponse.json(McpServerListResponseSchema.parse({ items }), {
      status: 200,
    });
  } catch (err) {
    if (err instanceof WorkflowRuntimeError) {
      return jsonError(err.statusCode, { error: err.message, code: err.code });
    }
    throw err;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await requireOrgRole(request, VAULT_WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id: projectId } = await context.params;
  if (!isUuid(projectId)) {
    return jsonError(400, {
      error: "ID de projeto inválido.",
      code: "INVALID_UUID",
    });
  }

  const body = await parseJsonBody(request, CreateMcpServerSchema);
  if (!body.ok) return body.response;

  const { db } = await getDb();
  try {
    const created = await createProjectMcpServerScoped(db, {
      organizationId: auth.actor.organizationId,
      projectId,
      masterKey: getServerMasterKey(),
      input: body.data,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (err instanceof WorkflowRuntimeError) {
      return jsonError(err.statusCode, { error: err.message, code: err.code });
    }
    throw err;
  }
}
