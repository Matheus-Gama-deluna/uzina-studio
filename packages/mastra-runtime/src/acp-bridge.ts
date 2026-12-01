import path from "node:path";
import { AcpAgent, createACPTool, type AcpAgentOptions } from "@mastra/acp";
import type { Workspace } from "@mastra/core/workspace";
import {
  ALLOWED_ACP_COMMANDS,
  AcpRunnerProfileSchema,
  type AcpRunnerProfile,
} from "@uzina/contracts";
import { assertPathInsideWorkspace } from "@uzina/core";

export class AcpSecurityError extends Error {
  readonly code = "ACP_SECURITY_VIOLATION";

  constructor(message: string) {
    super(message);
    this.name = "AcpSecurityError";
  }
}

export function validateAcpRunnerProfile(
  input: unknown
): AcpRunnerProfile {
  const parsed = AcpRunnerProfileSchema.safeParse(input);
  if (!parsed.success) {
    throw new AcpSecurityError(
      `Perfil ACP inválido ou fora da allowlist (${ALLOWED_ACP_COMMANDS.join(", ")}): ${parsed.error.issues[0]?.message ?? "erro de validação"}`
    );
  }
  return parsed.data;
}

export interface CreateUzinaAcpAgentParams {
  profile: AcpRunnerProfile;
  description: string;
  workspaceRoot: string;
  workspace?: Workspace;
  onPermissionRequest?: AcpAgentOptions["onPermissionRequest"];
}

/**
 * Instancia AcpAgent (@mastra/acp) com allowlist estrita de binários (sem shell: true),
 * contenção no Workspace (preservando Test Lock + toolPolicies) e bloqueio fail-closed
 * em onPermissionRequest quando requirePermissionBridge está ativo sem handler HITL.
 */
export function createUzinaAcpAgent(
  params: CreateUzinaAcpAgentParams
): AcpAgent {
  const profile = validateAcpRunnerProfile(params.profile);
  const safeCwd = assertPathInsideWorkspace(
    path.resolve(params.workspaceRoot),
    path.resolve(params.workspaceRoot),
    { allowRoot: true }
  );

  const safePermissionHandler: AcpAgentOptions["onPermissionRequest"] =
    params.onPermissionRequest ??
    (profile.requirePermissionBridge
      ? async () => ({
          outcome: { outcome: "cancelled" },
        })
      : undefined);

  return new AcpAgent({
    id: profile.id,
    name: `Uzina ACP (${profile.command})`,
    description: params.description,
    command: profile.command,
    args: profile.args,
    cwd: safeCwd,
    // Ambiente mínimo: nunca repassa chaves do Cofre ou process.env completo
    env: {
      PATH: process.env.PATH ?? "",
    },
    workspace: params.workspace,
    persistSession: profile.persistSession,
    ...(safePermissionHandler
      ? { onPermissionRequest: safePermissionHandler }
      : {}),
  });
}

export function createUzinaAcpTool(params: CreateUzinaAcpAgentParams) {
  const profile = validateAcpRunnerProfile(params.profile);
  const safeCwd = assertPathInsideWorkspace(
    path.resolve(params.workspaceRoot),
    path.resolve(params.workspaceRoot),
    { allowRoot: true }
  );
  const safePermissionHandler: AcpAgentOptions["onPermissionRequest"] =
    params.onPermissionRequest ??
    (profile.requirePermissionBridge
      ? async () => ({
          outcome: { outcome: "cancelled" },
        })
      : undefined);

  return createACPTool({
    id: profile.id,
    description: params.description,
    command: profile.command,
    args: profile.args,
    cwd: safeCwd,
    env: {
      PATH: process.env.PATH ?? "",
    },
    workspace: params.workspace,
    persistSession: profile.persistSession,
    ...(safePermissionHandler
      ? { onPermissionRequest: safePermissionHandler }
      : {}),
  });
}
