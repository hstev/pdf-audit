import { errorMessage, msg, type Message } from '../model/message';
import type { EngineEvent } from '../model/progress';
import type { StepRecord } from '../model/report';
import type { AnalysisContext } from './context';
import type { AnalysisStep, StepProgress, StepRequirement } from './step';

type Emit = (event: EngineEvent) => void;

/** Intervalo mínimo entre mensajes de progreso, para no saturar la UI. */
const PROGRESS_THROTTLE_MS = 60;

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Ejecuta los pasos en orden. Un fallo en un paso no detiene el análisis:
 * queda registrado y el resto de secciones se siguen generando.
 */
export async function runPipeline(
  steps: readonly AnalysisStep[],
  ctx: AnalysisContext,
  emit: Emit,
): Promise<void> {
  const totalWeight = steps.reduce((sum, s) => sum + s.weight, 0);
  const records: StepRecord[] = steps.map((s) => ({
    id: s.id,
    label: s.label,
    status: 'pending',
    durationMs: null,
    error: null,
  }));
  ctx.report.steps = records;
  emit({ type: 'steps', steps: structuredClone(records) });

  let completedWeight = 0;
  const startedAll = performance.now();

  for (const [i, step] of steps.entries()) {
    const record = records[i];
    const missing = (step.requires ?? []).filter((r) => ctx[r] === null);
    if (missing.length) {
      record.status = 'skipped';
      record.error = describeMissing(missing);
      completedWeight += step.weight;
      emit({ type: 'step-status', step: { ...record }, overall: completedWeight / totalWeight });
      continue;
    }

    record.status = 'running';
    emit({ type: 'step-status', step: { ...record }, overall: completedWeight / totalWeight });
    await nextTick();

    let lastEmit = 0;
    const progress: StepProgress = {
      report(message, fraction = null) {
        const now = performance.now();
        if (now - lastEmit < PROGRESS_THROTTLE_MS && fraction !== 1) return;
        lastEmit = now;
        const clamped = fraction === null ? null : Math.min(1, Math.max(0, fraction));
        emit({
          type: 'step-progress',
          stepId: step.id,
          fraction: clamped,
          message,
          overall: (completedWeight + step.weight * (clamped ?? 0)) / totalWeight,
        });
      },
      yield: nextTick,
    };

    const started = performance.now();
    try {
      progress.report(step.label, 0);
      await step.run(ctx, progress);
      record.status = 'done';
    } catch (error) {
      record.status = 'error';
      record.error = errorMessage(error);
      console.error(`[pdf-audit] Paso "${step.id}" falló`, error);
    }
    record.durationMs = Math.round(performance.now() - started);
    completedWeight += step.weight;
    emit({ type: 'step-status', step: { ...record }, overall: completedWeight / totalWeight });
  }

  ctx.report.totalDurationMs = Math.round(performance.now() - startedAll);
}

function describeMissing(missing: StepRequirement[]): Message {
  const reasons: Record<StepRequirement, Message> = {
    pdfjs: msg('errors.missingPdfjs'),
    pdflib: msg('errors.missingPdflib'),
  };
  return msg('errors.skipped', { reasons: missing.map((m) => reasons[m]) });
}
