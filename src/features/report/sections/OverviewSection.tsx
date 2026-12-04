import {
  ChevronRight,
  FileDigit,
  FileSignature,
  Files,
  GitBranch,
  HardDrive,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  SquareStack,
  TextCursorInput,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Finding, Severity } from '@/core/model/report';
import { useMessage } from '@/i18n/useMessage';
import { cx } from '@/lib/cx';
import { formatBytes, formatDateTime, formatDuration, formatNumber } from '@/lib/format';
import { Card, CopyButton, EmptyState, KeyValueList, SectionHeader, SeverityBadge, StatCard, layout, type Tone } from '@/ui';
import { useReport } from '../ReportContext';
import styles from './OverviewSection.module.css';

const VERDICT_TONE: Record<Severity | 'none', Tone> = {
  high: 'danger',
  medium: 'warning',
  low: 'info',
  info: 'success',
  none: 'success',
};

export function OverviewSection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report, navigate } = useReport();
  const { findings } = report;
  const worst = findings[0]?.severity ?? 'none';
  const tone = VERDICT_TONE[worst];
  const counts = countBySeverity(findings);
  const sigs = report.signatures?.signatures ?? [];
  const validSigs = sigs.filter((s) => s.overall === 'pass' || s.overall === 'warn').length;
  const sha256 = report.hashes?.find((h) => h.algorithm === 'SHA-256')?.hex;
  const info = report.metadata?.info ?? {};

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('overview.title')} description={t('overview.description')} />

      <div className={cx(styles.verdict, styles[tone])} role="status">
        <span className={styles.verdictIcon} aria-hidden="true">
          {worst === 'high' || worst === 'medium' ? <ShieldAlert /> : <ShieldCheck />}
        </span>
        <div className={styles.verdictText}>
          <p className={styles.verdictTitle}>{t(`overview.verdict.${worst}.title`)}</p>
          <p>{t(`overview.verdict.${worst}.text`)}</p>
        </div>
        <dl className={styles.verdictCounts}>
          {(['high', 'medium', 'low', 'info'] as const).map((s) => (
            <div key={s}>
              <dt>
                <SeverityBadge severity={s} />
              </dt>
              <dd>{counts[s]}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={layout.stats}>
        <StatCard
          label={t('overview.stats.pages')}
          value={formatNumber(report.document?.pageCount ?? report.pages?.length)}
          icon={<Files />}
          onClick={() => navigate('pages')}
        />
        <StatCard label={t('overview.stats.size')} value={formatBytes(report.file.size)} icon={<HardDrive />} onClick={() => navigate('file')} />
        <StatCard
          label={t('overview.stats.version')}
          value={report.structure?.effectiveVersion ?? '—'}
          detail={report.metadata?.pdfaConformance ?? (report.structure?.linearized ? t('overview.stats.linearized') : undefined)}
          icon={<FileDigit />}
          onClick={() => navigate('structure')}
        />
        <StatCard
          label={t('overview.stats.revisions')}
          value={formatNumber(report.structure?.revisions.length)}
          detail={
            report.structure && report.structure.revisions.length > 1 ? t('overview.stats.incremental') : t('overview.stats.single')
          }
          icon={<GitBranch />}
          tone={report.structure && report.structure.revisions.length > 1 ? 'info' : 'neutral'}
          onClick={() => navigate('structure')}
        />
        <StatCard
          label={t('overview.stats.signatures')}
          value={sigs.length ? `${validSigs} / ${sigs.length}` : '0'}
          detail={sigs.length ? t('overview.stats.validOfTotal') : t('overview.stats.noSignatures')}
          icon={<FileSignature />}
          tone={!sigs.length ? 'neutral' : sigs.some((s) => s.overall === 'fail') ? 'danger' : 'success'}
          onClick={() => navigate('signatures')}
        />
        <StatCard
          label={t('overview.stats.annotations')}
          value={formatNumber(report.annotations?.length)}
          icon={<MessageSquare />}
          onClick={() => navigate('annotations')}
        />
        <StatCard
          label={t('overview.stats.fields')}
          value={formatNumber(report.forms?.fieldCount ?? 0)}
          icon={<TextCursorInput />}
          onClick={() => navigate('forms')}
        />
        <StatCard
          label={t('overview.stats.objects')}
          value={formatNumber(report.objects?.count)}
          icon={<SquareStack />}
          onClick={() => navigate('objects')}
        />
      </div>

      <div className={layout.grid2}>
        <Card title={t('overview.identification')}>
          <KeyValueList
            items={[
              { label: t('overview.docTitle'), value: info.Title },
              { label: t('overview.author'), value: info.Author },
              { label: t('overview.creator'), value: info.Creator },
              { label: t('overview.producer'), value: info.Producer },
              { label: t('overview.created'), value: formatDate(report, 'CreationDate') },
              { label: t('overview.modified'), value: formatDate(report, 'ModDate') },
              {
                label: 'SHA-256',
                value: sha256 && (
                  <span className="mono" title={sha256}>
                    {sha256}
                  </span>
                ),
                copy: sha256,
              },
            ]}
          />
        </Card>

        <Card title={t('overview.findings')} description={t('overview.findingsDescription')}>
          {findings.length === 0 ? (
            <EmptyState icon={<ShieldCheck />} title={t('overview.noFindings')} />
          ) : (
            <ul className={styles.findings} role="list">
              {findings.map((f) => (
                <li key={f.id}>
                  <button type="button" className={styles.finding} onClick={() => navigate(f.section)}>
                    <SeverityBadge severity={f.severity} />
                    <span className={styles.findingBody}>
                      <span className={styles.findingTitle}>{tm(f.title)}</span>
                      {f.detail && <span className={styles.findingDetail}>{tm(f.detail)}</span>}
                    </span>
                    <span className={styles.findingCategory}>{tm(f.category)}</span>
                    <ChevronRight aria-hidden="true" className={styles.chevron} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <p className={styles.footer}>
        {t('overview.footer', {
          date: formatDateTime(report.generatedAt),
          duration: formatDuration(report.totalDurationMs),
          version: report.engineVersion,
        })}
        {sha256 && (
          <>
            {' '}
            · <CopyButton value={JSON.stringify({ file: report.file.name, sha256 })} label={t('overview.copyReference')} />
          </>
        )}
      </p>
    </div>
  );
}

function countBySeverity(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  return counts;
}

function formatDate(report: ReturnType<typeof useReport>['report'], key: string) {
  const date = report.metadata?.infoDates.find((d) => d.key === key);
  return date ? formatDateTime(date.iso ?? date.raw) : null;
}
