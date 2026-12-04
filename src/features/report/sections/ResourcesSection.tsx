import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatBytes } from '@/lib/format';
import { Badge, Card, DataTable, SectionHeader, Tabs, layout } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';

const pagesText = (pages: number[]) => (pages.length > 8 ? `${pages.slice(0, 8).join(', ')}… (${pages.length})` : pages.join(', '));

export function ResourcesSection() {
  const { t } = useTranslation(['report', 'common']);
  const { report } = useReport();
  const [tab, setTab] = useState('fonts');
  const res = report.resources;
  if (!res) return <Unavailable stepId="pages" what={t('resources.what')} />;
  const yesNo = (value: boolean) => (value ? t('common:values.yes') : t('common:values.no'));

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('resources.title')} reference={[iso('§9'), iso('§8.9')]} description={t('resources.description')} />
      <Card>
        <Tabs
          label={t('resources.types')}
          selected={tab}
          onSelect={setTab}
          tabs={[
            {
              id: 'fonts',
              label: t('resources.fonts'),
              count: res.fonts.length,
              content: (
                <DataTable
                  label={t('resources.fonts')}
                  rows={res.fonts}
                  rowKey={(f) => `${f.objectRef}-${f.baseFont}-${f.pages[0]}`}
                  searchText={(f) => `${f.baseFont} ${f.subtype} ${f.encoding ?? ''}`}
                  emptyMessage={t('resources.noFonts')}
                  columns={[
                    {
                      key: 'name',
                      header: t('resources.fontColumns.name'),
                      render: (f) => <span className="mono">{f.baseFont}</span>,
                      sortValue: (f) => f.baseFont,
                    },
                    { key: 'type', header: t('resources.fontColumns.type'), render: (f) => f.subtype, sortValue: (f) => f.subtype },
                    {
                      key: 'emb',
                      header: t('resources.fontColumns.embedded'),
                      render: (f) =>
                        f.embedded ? (
                          <Badge tone="success">{f.embeddedFormat ?? t('common:values.yes')}</Badge>
                        ) : (
                          <Badge tone="warning">{t('common:values.no')}</Badge>
                        ),
                      sortValue: (f) => (f.embedded ? 1 : 0),
                    },
                    { key: 'subset', header: t('resources.fontColumns.subset'), render: (f) => yesNo(f.subset) },
                    { key: 'enc', header: t('resources.fontColumns.encoding'), render: (f) => f.encoding ?? '—' },
                    { key: 'uni', header: t('resources.fontColumns.toUnicode'), render: (f) => yesNo(f.toUnicode) },
                    { key: 'pages', header: t('resources.fontColumns.pages'), render: (f) => pagesText(f.pages) },
                    { key: 'ref', header: t('resources.fontColumns.object'), render: (f) => <code>{f.objectRef}</code> },
                  ]}
                />
              ),
            },
            {
              id: 'images',
              label: t('resources.images'),
              count: res.images.length,
              content: (
                <DataTable
                  label={t('resources.images')}
                  rows={res.images}
                  rowKey={(i) => `${i.objectRef}-${i.pages[0]}`}
                  searchText={(i) => `${i.colorSpace ?? ''} ${i.filters.join(' ')}`}
                  emptyMessage={t('resources.noImages')}
                  columns={[
                    { key: 'ref', header: t('resources.imageColumns.object'), render: (i) => <code>{i.objectRef}</code> },
                    {
                      key: 'dim',
                      header: t('resources.imageColumns.dimensions'),
                      render: (i) => t('resources.pixels', { width: i.width, height: i.height }),
                      sortValue: (i) => i.width * i.height,
                    },
                    {
                      key: 'cs',
                      header: t('resources.imageColumns.colorSpace'),
                      render: (i) => i.colorSpace ?? (i.isMask ? t('resources.mask') : '—'),
                    },
                    { key: 'bpc', header: t('resources.imageColumns.bits'), align: 'end', render: (i) => i.bitsPerComponent ?? '—' },
                    {
                      key: 'filter',
                      header: t('resources.imageColumns.compression'),
                      render: (i) => i.filters.join(', ') || t('common:values.none'),
                    },
                    {
                      key: 'size',
                      header: t('resources.imageColumns.size'),
                      align: 'end',
                      render: (i) => formatBytes(i.encodedLength),
                      sortValue: (i) => i.encodedLength,
                    },
                    { key: 'pages', header: t('resources.imageColumns.pages'), render: (i) => pagesText(i.pages) },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
