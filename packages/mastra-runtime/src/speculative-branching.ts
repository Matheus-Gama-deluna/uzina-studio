import {
  SpeculativeBranchRunSchema,
  type SpeculativeBranchRun,
} from "@uzina/contracts";

export interface SpeculativeCandidateOutcome {
  candidateIndex: 0 | 1;
  threadId: string;
  worktreePath: string;
  verifierScore: number;
  totalTokens: number;
  summary: string;
}

export interface SpeculativeBranchingResult {
  deliverableId: string;
  sourceThreadId: string;
  winner: SpeculativeCandidateOutcome;
  loser: SpeculativeCandidateOutcome;
  cleanedLoserWorktree: boolean;
}

/**
 * Executa Speculative Branching (2 candidatos paralelos) a partir da thread atual via `copyThread`,
 * avalia ambos pela política `verifier_score_then_tokens` (maior score; desempate por menos tokens),
 * promove o vencedor e limpa automaticamente o worktree/branch perdedor.
 */
export async function runSpeculativeBranching(params: {
  config: SpeculativeBranchRun;
  copyThread: (sourceThreadId: string, candidateIndex: 0 | 1) => Promise<string>;
  executeCandidate: (input: {
    candidateIndex: 0 | 1;
    threadId: string;
  }) => Promise<Omit<SpeculativeCandidateOutcome, "candidateIndex" | "threadId">>;
  cleanupLoserWorktree: (worktreePath: string) => Promise<void>;
}): Promise<SpeculativeBranchingResult> {
  const parsed = SpeculativeBranchRunSchema.parse(params.config);

  const [thread0, thread1] = await Promise.all([
    params.copyThread(parsed.sourceThreadId, 0),
    params.copyThread(parsed.sourceThreadId, 1),
  ]);

  const [res0, res1] = await Promise.all([
    params.executeCandidate({ candidateIndex: 0, threadId: thread0 }),
    params.executeCandidate({ candidateIndex: 1, threadId: thread1 }),
  ]);

  const cand0: SpeculativeCandidateOutcome = {
    candidateIndex: 0,
    threadId: thread0,
    ...res0,
  };
  const cand1: SpeculativeCandidateOutcome = {
    candidateIndex: 1,
    threadId: thread1,
    ...res1,
  };

  const cand1Wins =
    cand1.verifierScore > cand0.verifierScore ||
    (cand1.verifierScore === cand0.verifierScore &&
      cand1.totalTokens < cand0.totalTokens);

  const winner = cand1Wins ? cand1 : cand0;
  const loser = cand1Wins ? cand0 : cand1;

  await params.cleanupLoserWorktree(loser.worktreePath);

  return {
    deliverableId: parsed.deliverableId,
    sourceThreadId: parsed.sourceThreadId,
    winner,
    loser,
    cleanedLoserWorktree: true,
  };
}
