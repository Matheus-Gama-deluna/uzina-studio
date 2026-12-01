import { Agent } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";

export class AntiSelfApprovalError extends Error {
  readonly code = "ANTI_SELF_APPROVAL_VIOLATION";

  constructor(message: string) {
    super(message);
    this.name = "AntiSelfApprovalError";
  }
}

/**
 * Trava estrutural: o papel Builder (ou a sessão que implementou o código)
 * jamais pode aprovar o próprio PR, emitir parecer de review ou resolver decisão HITL.
 */
export function assertNotSelfApproval(params: {
  actorRole: string;
  builderSessionId?: string | null;
  reviewerSessionId?: string | null;
  action?: "approve_pr" | "review_verdict" | "resolve_decision";
}): void {
  const normalizedRole = params.actorRole.trim().toLowerCase();
  if (
    normalizedRole === "builder" ||
    normalizedRole === "coding_agent" ||
    normalizedRole === "tech_lead_builder"
  ) {
    throw new AntiSelfApprovalError(
      `Papel '${params.actorRole}' não pode executar '${params.action ?? "aprovação"}': Builder nunca aprova próprio código.`
    );
  }

  if (
    params.builderSessionId &&
    params.reviewerSessionId &&
    params.builderSessionId === params.reviewerSessionId
  ) {
    throw new AntiSelfApprovalError(
      `Sessão '${params.reviewerSessionId}' atuou como Builder e não pode atuar como Verifier/Reviewer.`
    );
  }
}

export interface UzinaSupervisorAgents {
  discovery: Agent;
  architect: Agent;
  ux: Agent;
  builder: Agent;
  verifier: Agent;
}

export interface CreateUzinaSupervisorOptions {
  model: MastraModelConfig;
  agents: UzinaSupervisorAgents;
  onDelegationAudit?: (event: {
    phase: "start" | "complete";
    primitiveId: string;
    primitiveType: string;
  }) => void;
}

export function createUzinaAgencySupervisor(
  options: CreateUzinaSupervisorOptions
) {
  return new Agent({
    id: "uzina-agency-supervisor",
    name: "Uzina Agency Supervisor",
    instructions: [
      "Você é o Supervisor da Fábrica Uzina Studio.",
      "Delegue descoberta, arquitetura, UX, implementação (builder) e verificação independente (verifier).",
      "REGRA INEGOCIÁVEL: O agente builder nunca pode aprovar o próprio código nem executar review final.",
    ].join("\n"),
    model: options.model,
    agents: {
      discovery: options.agents.discovery,
      architect: options.agents.architect,
      ux: options.agents.ux,
      builder: options.agents.builder,
      verifier: options.agents.verifier,
    },
    defaultOptions: {
      delegation: {
        hookErrorStrategy: "throw",
        includeSubAgentToolResultsInModelContext: false,
        enableResultReferences: true,
        onDelegationStart: async (ctx) => {
          options.onDelegationAudit?.({
            phase: "start",
            primitiveId: ctx.primitiveId,
            primitiveType: ctx.primitiveType,
          });
          if (
            ctx.primitiveId === "builder" &&
            /(?:approve|aprovar|aprova[cç][aã]o|merge|review|revisar|parecer|resolver\s+decis[aã]o)/i.test(
              ctx.prompt
            )
          ) {
            throw new AntiSelfApprovalError(
              "Delegação bloqueada: Builder não pode receber tarefa de aprovação/merge/review."
            );
          }
        },
        onDelegationComplete: async (ctx) => {
          options.onDelegationAudit?.({
            phase: "complete",
            primitiveId: ctx.primitiveId,
            primitiveType: ctx.primitiveType,
          });
        },
      },
    },
  });
}

export interface GoalLoopResult {
  achieved: boolean;
  runsExecuted: number;
  finalScore: number;
  verdict: "passed" | "failed_max_runs";
}

export async function createGoalDrivenBuilderVerifierLoop(params: {
  maxRuns?: number;
  builderSessionId: string;
  verifierSessionId: string;
  runBuilderIteration: (attempt: number) => Promise<void>;
  runVerifierScore: (attempt: number) => Promise<number>;
}): Promise<GoalLoopResult> {
  assertNotSelfApproval({
    actorRole: "qa_appsec",
    builderSessionId: params.builderSessionId,
    reviewerSessionId: params.verifierSessionId,
    action: "review_verdict",
  });

  const maxRuns = Math.min(Math.max(params.maxRuns ?? 3, 1), 5);
  let finalScore = 0;

  for (let attempt = 1; attempt <= maxRuns; attempt += 1) {
    await params.runBuilderIteration(attempt);
    finalScore = await params.runVerifierScore(attempt);
    if (finalScore >= 1) {
      return {
        achieved: true,
        runsExecuted: attempt,
        finalScore,
        verdict: "passed",
      };
    }
  }

  return {
    achieved: false,
    runsExecuted: maxRuns,
    finalScore,
    verdict: "failed_max_runs",
  };
}
