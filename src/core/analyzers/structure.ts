import type { AnalysisStep } from '../engine/step';
import { msg } from '../model/message';
import { parseStructure } from '../pdf/structureParser';
import { sha256 } from './hashes';

export const structureStep: AnalysisStep = {
  id: 'structure',
  label: msg('steps.structure'),
  weight: 8,
  async run(ctx, progress) {
    progress.report(msg('progress.structureLocate'), 0.1);
    await progress.yield();
    const core = parseStructure(ctx.bytes);

    const { revisions } = core;
    for (const [i, revision] of revisions.entries()) {
      progress.report(
        msg('progress.revisionHash', { index: i + 1, total: revisions.length }),
        0.4 + (0.6 * i) / Math.max(1, revisions.length),
      );
      await progress.yield();
      revision.sha256 = await sha256(ctx.bytes.subarray(0, revision.endOffset));
    }

    ctx.report.structure = {
      ...core,
      catalogVersion: null,
      effectiveVersion: core.headerVersion,
    };
  },
};
