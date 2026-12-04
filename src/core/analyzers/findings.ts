import type { AnalysisStep } from '../engine/step';
import { msg } from '../model/message';
import { evaluateFindings } from '../findings/rules';

export const findingsStep: AnalysisStep = {
  id: 'findings',
  label: msg('steps.findings'),
  weight: 1,
  async run(ctx, progress) {
    progress.report(msg('progress.findings'), 0.5);
    ctx.report.findings = evaluateFindings(ctx.report);
  },
};
