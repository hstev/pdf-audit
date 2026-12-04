import { Eye } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnnotationInfo } from '@/core/model/report';
import { useMessage } from '@/i18n/useMessage';
import { formatDateTime, formatNumber } from '@/lib/format';
import { Badge, Button, Card, DataTable, KeyValueList, SectionHeader, layout } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { annotationLabel } from './annotationLabel';
import { Unavailable } from './Unavailable';
import styles from './sections.module.css';

export function AnnotationsSection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report, navigate } = useReport();
  const [type, setType] = useState('all');
  const annotations = report.annotations;

  const types = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of annotations ?? []) counts.set(a.subtype, (counts.get(a.subtype) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [annotations]);

  if (!annotations) return <Unavailable stepId="annotations" what={t('annotations.what')} />;
  const rows = type === 'all' ? annotations : annotations.filter((a) => a.subtype === type);
  const actionText = (a: AnnotationInfo) => a.uri ?? a.actions.map((m) => tm(m)).join(' · ');

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('annotations.title')} reference={iso('§12.5')} description={t('annotations.description')} />
      {types.length > 0 && (
        <div className={layout.chips}>
          {types.map(([subtype, n]) => (
            <Badge key={subtype} tone="neutral">
              {annotationLabel(subtype)}: {formatNumber(n)}
            </Badge>
          ))}
        </div>
      )}
      <Card flush>
        <DataTable
          label={t('annotations.table')}
          rows={rows}
          rowKey={(a) => `${a.page}-${a.id}`}
          searchText={(a) =>
            `${a.subtype} ${annotationLabel(a.subtype)} ${a.author ?? ''} ${a.contents ?? ''} ${actionText(a)} ${a.fieldName ?? ''}`
          }
          emptyMessage={t('annotations.empty')}
          toolbar={
            <label className={styles.select}>
              <span>{t('annotations.type')}</span>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="all">{t('annotations.all')}</option>
                {types.map(([subtype, n]) => (
                  <option key={subtype} value={subtype}>
                    {annotationLabel(subtype)} ({n})
                  </option>
                ))}
              </select>
            </label>
          }
          renderExpanded={(a) => (
            <div className={layout.stack}>
              <KeyValueList
                columns={2}
                items={[
                  { label: t('annotations.fields.id'), value: a.id, mono: true },
                  { label: t('annotations.fields.subtype'), value: `/${a.subtype}`, mono: true },
                  { label: t('annotations.fields.rect'), value: a.rect && `[${a.rect.join(' ')}]`, mono: true },
                  { label: t('annotations.fields.color'), value: a.color && <ColorSwatch color={a.color} /> },
                  { label: t('annotations.fields.author'), value: a.author },
                  { label: t('annotations.fields.subject'), value: a.subject },
                  { label: t('annotations.fields.created'), value: a.creationDate && formatDateTime(a.creationDate) },
                  { label: t('annotations.fields.modified'), value: a.modificationDate && formatDateTime(a.modificationDate) },
                  { label: t('annotations.fields.flags'), value: a.flags.join(', ') },
                  { label: t('annotations.fields.inReplyTo'), value: a.inReplyTo, mono: true },
                  { label: t('annotations.fields.field'), value: a.fieldName && `${a.fieldName} (${a.fieldType})` },
                  {
                    label: t('annotations.fields.appearance'),
                    value: a.hasAppearance ? t('common:values.yes') : t('common:values.no'),
                  },
                  { label: t('annotations.fields.actions'), value: actionText(a) || null },
                  { label: t('annotations.fields.contents'), value: a.contents && <span className={styles.prewrap}>{a.contents}</span> },
                ]}
              />
              <div>
                <Button size="sm" icon={<Eye />} onClick={() => navigate('viewer', { page: a.page })}>
                  {t('annotations.viewOnPage')}
                </Button>
              </div>
            </div>
          )}
          columns={[
            { key: 'page', header: t('annotations.columns.page'), render: (a) => a.page, sortValue: (a) => a.page, width: '64px' },
            {
              key: 'type',
              header: t('annotations.columns.type'),
              render: (a) => annotationLabel(a.subtype),
              sortValue: (a) => a.subtype,
            },
            {
              key: 'author',
              header: t('annotations.columns.author'),
              render: (a) => a.author ?? <span className="muted">—</span>,
              sortValue: (a) => a.author,
            },
            {
              key: 'content',
              header: t('annotations.columns.content'),
              render: (a) => <span className={styles.clamp}>{a.contents ?? (actionText(a) || a.fieldName) ?? ''}</span>,
            },
            {
              key: 'date',
              header: t('annotations.columns.modified'),
              render: (a) => (a.modificationDate ? formatDateTime(a.modificationDate) : <span className="muted">—</span>),
              sortValue: (a) => a.modificationDate,
            },
          ]}
        />
      </Card>
    </div>
  );
}

function ColorSwatch({ color }: { color: string }) {
  return (
    <span className={styles.swatch}>
      <span style={{ background: color }} aria-hidden="true" />
      <code>{color}</code>
    </span>
  );
}
