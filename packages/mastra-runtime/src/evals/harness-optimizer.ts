import {
  HarnessAuditReportSchema,
  type HarnessAuditReport,
} from "@uzina/contracts";
import {
  compareUzinaExperiments,
  runTrajectoryEvalSuite,
} from "./trajectory-evals.js";

export interface RunUzinaHarnessAuditInput {
  projectId?: string | null;
  baselineExperimentId?: string;
  candidateExperimentId?: string | null;
  baselineScores?: number[];
  candidateScores?: number[];
}

/**
 * Executa auditoria estatística do harness (uzina harness audit):
 * compara baseline vs candidato com compareExperiments() + isRegression()
 * e rejeita automaticamente qualquer candidato com regressão.
 */
export async function runUzinaHarnessAudit(
  input: RunUzinaHarnessAuditInput = {}
): Promise<HarnessAuditReport> {
  const trajectoryReport = await runTrajectoryEvalSuite({
    suiteName: "uzina-harness-audit-suite",
  });

  const baselineId = input.baselineExperimentId ?? "baseline-core";
  const candidateId = input.candidateExperimentId ?? null;

  if (!candidateId || !input.candidateScores) {
    return HarnessAuditReportSchema.parse({
      projectId: input.projectId ?? null,
      executedAt: new Date().toISOString(),
      baselineExperimentId: baselineId,
      candidateExperimentId: candidateId,
      improved: false,
      regressionDetected: !trajectoryReport.passed,
      decision: "no_candidate",
      summary: trajectoryReport.passed
        ? `Baseline saudável (${trajectoryReport.passedCases}/${trajectoryReport.totalCases} casos).`
        : `Baseline com falhas (${trajectoryReport.failedCases} casos).`,
      comparisons: [],
    });
  }

  const baselineScores =
    input.baselineScores ??
    trajectoryReport.results.map((r) => (r.passed ? 1 : 0));

  const comparison = compareUzinaExperiments({
    baselineId,
    candidateId,
    baselineScores,
    candidateScores: input.candidateScores,
  });

  const decision = comparison.regressionDetected
    ? "reject_regression"
    : comparison.improved
      ? "accept_draft"
      : "no_candidate";

  return HarnessAuditReportSchema.parse({
    projectId: input.projectId ?? null,
    executedAt: new Date().toISOString(),
    baselineExperimentId: baselineId,
    candidateExperimentId: candidateId,
    improved: comparison.improved,
    regressionDetected: comparison.regressionDetected,
    decision,
    summary: comparison.regressionDetected
      ? `Candidato '${candidateId}' rejeitado por regressão (delta=${comparison.meanDelta}).`
      : comparison.improved
        ? `Candidato '${candidateId}' aprovado para rascunho (delta=+${comparison.meanDelta}).`
        : `Candidato '${candidateId}' sem ganho estatístico (delta=${comparison.meanDelta}).`,
    comparisons: [comparison],
  });
}
