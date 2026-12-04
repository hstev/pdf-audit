import { useTranslation } from 'react-i18next';
import type { StepStatus } from '@/core/model/report';
import { useMessage } from '@/i18n/useMessage';
import { formatDateTime, formatDuration } from '@/lib/format';
import { Badge, Card, DataTable, KeyValueList, SectionHeader, layout, type Tone } from '@/ui';
import { useReport } from '../ReportContext';

const STATUS_TONE: Record<StepStatus, Tone> = {
  pending: 'neutral',
  running: 'accent',
  done: 'success',
  skipped: 'neutral',
  error: 'danger',
};

export function DiagnosticsSection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report } = useReport();
  return (
    <div className={layout.stack}>
      <SectionHeader title={t('diagnostics.title')} description={t('diagnostics.description')} />
      <Card title={t('diagnostics.execution')}>
        <KeyValueList
          columns={2}
          items={[
            { label: t('diagnostics.date'), value: formatDateTime(report.generatedAt) },
            { label: t('diagnostics.duration'), value: formatDuration(report.totalDurationMs) },
            { label: t('diagnostics.engine'), value: report.engineVersion },
            { label: t('diagnostics.environment'), value: t('diagnostics.environmentValue') },
          ]}
        />
      </Card>
      <Card title={t('diagnostics.steps')} flush>
        <DataTable
          label={t('diagnostics.stepsTable')}
          rows={report.steps}
          rowKey={(s) => s.id}
          columns={[
            { key: 'label', header: t('diagnostics.columns.step'), render: (s) => tm(s.label) },
            {
              key: 'status',
              header: t('diagnostics.columns.status'),
              render: (s) => <Badge tone={STATUS_TONE[s.status]}>{t(`common:stepStatus.${s.status}`)}</Badge>,
            },
            {
              key: 'time',
              header: t('diagnostics.columns.duration'),
              align: 'end',
              render: (s) => formatDuration(s.durationMs),
              sortValue: (s) => s.durationMs,
            },
            { key: 'error', header: t('diagnostics.columns.detail'), render: (s) => tm(s.error) },
          ]}
        />
      </Card>
    </div>
  );
}
