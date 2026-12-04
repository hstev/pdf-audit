import { CircleCheck, CircleDashed, CircleMinus, CircleX, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMessage } from '@/i18n/useMessage';
import { formatBytes, formatDuration, formatPercent } from '@/lib/format';
import { cx } from '@/lib/cx';
import { Button, ProgressBar, Spinner } from '@/ui';
import type { StepRecord } from '@/core/model/report';
import type { AnalysisState } from './useAnalysis';
import styles from './ProcessingScreen.module.css';

interface ProcessingScreenProps {
  state: AnalysisState;
  onCancel: () => void;
}

/** Pantalla de carga: progreso de lectura del archivo y de cada paso del análisis. */
export function ProcessingScreen({ state, onCancel }: ProcessingScreenProps) {
  const { t } = useTranslation();
  const tm = useMessage();
  const { file, load, phase, steps, current, overall } = state;
  const loadFraction = load.total ? load.loaded / load.total : 0;
  const loading = phase === 'loading';
  const done = steps.filter((s) => s.status !== 'pending' && s.status !== 'running').length;

  return (
    <div className={styles.screen}>
      <div className={styles.panel}>
        <div className={styles.file}>
          <span className={styles.fileIcon} aria-hidden="true">
            <FileText />
          </span>
          <div className={styles.fileText}>
            <p className={styles.fileName}>{file?.name}</p>
            <p className={styles.fileMeta}>{formatBytes(file?.size)}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onCancel}>
            {t('processing.cancel')}
          </Button>
        </div>

        <section className={styles.phase} aria-labelledby="load-title">
          <div className={styles.phaseHeader}>
            <h2 id="load-title" className={styles.phaseTitle}>
              {loading ? <Spinner label={t('processing.loading')} size={16} /> : <CircleCheck className={styles.ok} aria-hidden="true" />}
              {t('processing.loadTitle')}
            </h2>
            <span className={styles.percent}>{formatPercent(loading ? loadFraction : 1)}</span>
          </div>
          <ProgressBar value={loading ? loadFraction : 1} label={t('processing.loadTitle')} />
          <p className={styles.caption}>
            {t('processing.loadedOf', { loaded: formatBytes(loading ? load.loaded : load.total), total: formatBytes(load.total) })}
          </p>
        </section>

        <section className={cx(styles.phase, loading && styles.pending)} aria-labelledby="analysis-title">
          <div className={styles.phaseHeader}>
            <h2 id="analysis-title" className={styles.phaseTitle}>
              {!loading && <Spinner label={t('processing.analyzing')} size={16} />}
              {t('processing.analysisTitle')}
            </h2>
            <span className={styles.percent}>{loading ? '—' : formatPercent(overall)}</span>
          </div>
          <ProgressBar value={loading ? 0 : overall} label={t('processing.analysisTitle')} />
          <p className={styles.current} role="status" aria-live="polite">
            {loading ? t('processing.waitingLoad') : current ? tm(current.message) : t('processing.preparing')}
          </p>
          {current && current.fraction !== null && current.fraction > 0 && current.fraction < 1 && (
            <ProgressBar value={current.fraction} size="sm" label={t('processing.stepProgress')} className={styles.subProgress} />
          )}
        </section>

        {steps.length > 0 && (
          <section aria-label={t('processing.steps')}>
            <p className={styles.stepsTitle}>{t('processing.stepsCount', { done, total: steps.length })}</p>
            <ol className={styles.steps} role="list">
              {steps.map((step) => (
                <StepRow key={step.id} step={step} />
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

function StepRow({ step }: { step: StepRecord }) {
  const { t } = useTranslation();
  const tm = useMessage();
  const label = t(`stepStatus.${step.status}`);
  const icon = {
    pending: <CircleDashed className={styles.muted} aria-label={label} />,
    running: <Spinner label={label} size={16} />,
    done: <CircleCheck className={styles.ok} aria-label={label} />,
    skipped: <CircleMinus className={styles.muted} aria-label={label} />,
    error: <CircleX className={styles.err} aria-label={label} />,
  }[step.status];
  return (
    <li className={cx(styles.step, styles[step.status])}>
      <span className={styles.stepIcon}>{icon}</span>
      <span className={styles.stepLabel}>
        {tm(step.label)}
        {step.error && <span className={styles.stepError}>{tm(step.error)}</span>}
      </span>
      <span className={styles.stepTime}>{step.durationMs !== null ? formatDuration(step.durationMs) : ''}</span>
    </li>
  );
}
