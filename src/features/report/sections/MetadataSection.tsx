import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMessage } from '@/i18n/useMessage';
import { formatDateTime } from '@/lib/format';
import { Badge, Card, CodeBlock, DataTable, EmptyState, KeyValueList, SectionHeader, Tabs, WithHelp, layout } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';

/** Claves estándar del diccionario Info (ISO 32000-2 tabla 349). */
const INFO_KEYS = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped'] as const;
type InfoKey = (typeof INFO_KEYS)[number];
const isInfoKey = (key: string): key is InfoKey => (INFO_KEYS as readonly string[]).includes(key);

export function MetadataSection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report } = useReport();
  const [tab, setTab] = useState('info');
  const m = report.metadata;
  const d = report.document;
  if (!m) return <Unavailable stepId="metadata" what={t('metadata.what')} />;
  const yesNo = (value: boolean) => (value ? t('common:values.yes') : t('common:values.no'));

  const infoItems = Object.entries(m.info).map(([key, value]) => {
    const date = m.infoDates.find((x) => x.key === key);
    return {
      label: isInfoKey(key) ? t(`metadata.infoKeys.${key}`) : key,
      hint: isInfoKey(key) ? `/${key}` : `/${key} · ${t('metadata.customKey')}`,
      value: date ? (
        <>
          {formatDateTime(date.iso ?? date.raw)} <span className="mono muted">{date.raw}</span>
        </>
      ) : (
        value
      ),
    };
  });

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('metadata.title')} reference={[iso('§14.3'), { standard: 'xmp' }]} description={t('metadata.description')} />

      <Card title={t('metadata.properties')}>
        <KeyValueList
          columns={2}
          items={[
            { label: <WithHelp refs={iso('§14.9.2')}>{t('metadata.language')}</WithHelp>, value: m.language },
            { label: <WithHelp refs={{ standard: 'pdfa' }}>{t('metadata.pdfa')}</WithHelp>, value: m.pdfaConformance ?? t('metadata.notDeclared') },
            { label: <WithHelp refs={{ standard: 'pdfua' }}>{t('metadata.pdfua')}</WithHelp>, value: m.pdfuaPart ? `PDF/UA-${m.pdfuaPart}` : t('metadata.notDeclared') },
            { label: <WithHelp refs={iso('§14.7')}>{t('metadata.tagged')}</WithHelp>, value: d ? (d.isTagged ? t('metadata.taggedYes') : t('common:values.no')) : null },
            { label: t('metadata.structTree'), value: d ? (d.hasStructTree ? t('metadata.present') : t('metadata.absent')) : null },
            { label: t('metadata.pageLayout'), value: d?.pageLayout },
            { label: t('metadata.pageMode'), value: d?.pageMode },
            { label: <WithHelp refs={iso('§12.3.2 · §12.6')}>{t('metadata.openAction')}</WithHelp>, value: d?.openAction ? tm(d.openAction) : null },
            { label: t('metadata.portfolio'), value: d ? yesNo(d.isCollection) : null },
            ...Object.entries(d?.viewerPreferences ?? {}).map(([k, v]) => ({ label: t('metadata.preference', { name: k }), value: String(v) })),
          ]}
        />
      </Card>

      <Card>
        <Tabs
          label={t('metadata.sources')}
          selected={tab}
          onSelect={setTab}
          tabs={[
            {
              id: 'info',
              label: t('metadata.infoTab'),
              count: infoItems.length,
              content: infoItems.length ? (
                <KeyValueList items={infoItems} />
              ) : (
                <EmptyState title={t('metadata.noInfo')} />
              ),
            },
            {
              id: 'xmp',
              label: t('metadata.xmpTab'),
              count: m.xmp.properties.length,
              content: m.xmp.properties.length ? (
                <DataTable
                  label={t('metadata.xmpTab')}
                  rows={m.xmp.properties}
                  rowKey={(p) => `${p.prefix}:${p.name}`}
                  searchText={(p) => `${p.prefix}:${p.name} ${p.value}`}
                  columns={[
                    {
                      key: 'name',
                      header: t('metadata.columns.property'),
                      render: (p) => <code>{p.prefix ? `${p.prefix}:${p.name}` : p.name}</code>,
                      sortValue: (p) => `${p.prefix}:${p.name}`,
                    },
                    {
                      key: 'value',
                      header: t('metadata.columns.value'),
                      render: (p) => <span style={{ overflowWrap: 'anywhere' }}>{p.value}</span>,
                    },
                    {
                      key: 'ns',
                      header: t('metadata.columns.namespace'),
                      render: (p) =>
                        p.namespace ? <span className="mono muted">{p.namespace}</span> : <Badge>{t('metadata.unknownNamespace')}</Badge>,
                    },
                  ]}
                />
              ) : (
                <EmptyState title={t('metadata.noXmp')} />
              ),
            },
            {
              id: 'raw',
              label: t('metadata.rawTab'),
              content: m.xmp.raw ? (
                <CodeBlock code={m.xmp.raw} label={t('metadata.rawLabel')} maxHeight={520} />
              ) : (
                <EmptyState title={t('metadata.noRaw')} />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
