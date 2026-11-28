import { McpJsonRpcRequestSchema } from "@uzina/contracts";
import { getDb } from "@uzina/db";
import {
  WorkflowRuntimeError,
  handleUzinaMcpJsonRpcRequest,
} from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";
import { jsonError, parseJsonBody } from "@/lib/api-utils";
import { READ_ROLES, requireOrgRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOrgRole(request, READ_ROLES);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(request, McpJsonRpcRequestSchema);
  if (!body.ok) return body.response;

  const { db } = await getDb();
  try {
    const rpcResponse = await handleUzinaMcpJsonRpcRequest({
      db,
      organizationId: auth.actor.organizationId,
      actorRole: auth.actor.role,
      requestPayload: body.data,
    });
    return NextResponse.json(rpcResponse, { status: 200 });
  } catch (err) {
    if (err instanceof WorkflowRuntimeError) {
      return jsonError(err.statusCode, { error: err.message, code: err.code });
    }
    throw err;
  }
}
