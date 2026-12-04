import { Eye, ScanLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { describePageSize, formatNumber } from '@/lib/format';
import { Badge, Button, Card, DataTable, KeyValueList, SectionHeader, StatCard, layout } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';

export function PagesSection() {
  const { t } = useTranslation(['report', 'common']);
  const { report, navigate } = useReport();
  const pages = report.pages;
  if (!pages) return <Unavailable stepId="pages" what={t('pages.what')} />;

  const sizes = new Set(pages.map((p) => describePageSize(p.width, p.height)));
  const scanned = pages.filter((p) => p.likelyScanned).length;
  const totalChars = pages.reduce((s, p) => s + p.textCharacters, 0);

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('pages.title')} reference={iso('§7.7.3')} description={t('pages.description')} />
      <div className={layout.stats}>
        <StatCard label={t('pages.stats.pages')} value={formatNumber(pages.length)} />
        <StatCard label={t('pages.stats.formats')} value={formatNumber(sizes.size)} detail={[...sizes].slice(0, 2).join(' · ')} />
        <StatCard label={t('pages.stats.characters')} value={formatNumber(totalChars)} />
        <StatCard
          label={t('pages.stats.scanned')}
          value={formatNumber(scanned)}
          tone={scanned ? 'info' : 'neutral'}
          icon={<ScanLine />}
        />
      </div>
      <Card flush>
        <DataTable
          label={t('pages.table')}
          rows={pages}
          rowKey={(p) => String(p.number)}
          searchText={(p) => `${p.number} ${p.label ?? ''} ${describePageSize(p.width, p.height)}`}
          renderExpanded={(p) => (
            <div className={layout.grid2}>
              <KeyValueList
                items={[
                  { label: t('pages.object'), value: p.objectRef && `${p.objectRef} R`, mono: true },
                  { label: t('pages.sizePoints'), value: `${p.width} × ${p.height} pt`, mono: true },
                  { label: t('pages.userUnit'), value: p.userUnit !== 1 ? t('pages.userUnitCustom', { value: p.userUnit }) : '1' },
                  {
                    label: t('pages.transparency'),
                    value: p.hasTransparencyGroup ? t('common:values.yes') : t('common:values.no'),
                  },
                ]}
              />
              <KeyValueList
                items={p.boxes.map((b) => ({
                  label: `/${b.name}`,
                  value: `[${b.x} ${b.y} ${b.x + b.width} ${b.y + b.height}] · ${describePageSize(b.width, b.height)}`,
                  mono: true,
                }))}
              />
            </div>
          )}
          columns={[
            { key: 'n', header: '#', render: (p) => p.number, sortValue: (p) => p.number, width: '56px' },
            { key: 'label', header: t('pages.columns.label'), render: (p) => p.label ?? <span className="muted">—</span> },
            {
              key: 'size',
              header: t('pages.columns.size'),
              render: (p) => describePageSize(p.width, p.height),
              sortValue: (p) => p.width * p.height,
            },
            { key: 'rot', header: t('pages.columns.rotation'), align: 'end', render: (p) => `${p.rotation}°`, sortValue: (p) => p.rotation },
            {
              key: 'text',
              header: t('pages.columns.characters'),
              align: 'end',
              render: (p) => formatNumber(p.textCharacters),
              sortValue: (p) => p.textCharacters,
            },
            { key: 'fonts', header: t('pages.columns.fonts'), align: 'end', render: (p) => p.fontCount, sortValue: (p) => p.fontCount },
            { key: 'img', header: t('pages.columns.images'), align: 'end', render: (p) => p.imageCount, sortValue: (p) => p.imageCount },
            {
              key: 'annots',
              header: t('pages.columns.annotations'),
              align: 'end',
              render: (p) => p.annotationCount,
              sortValue: (p) => p.annotationCount,
            },
            {
              key: 'flags',
              header: t('pages.columns.notes'),
              render: (p) => (p.likelyScanned ? <Badge tone="info">{t('pages.scannedBadge')}</Badge> : null),
            },
            {
              key: 'view',
              header: <span className="visually-hidden">{t('pages.view')}</span>,
              align: 'end',
              render: (p) => (
                <Button size="sm" variant="ghost" iconOnly icon={<Eye />} onClick={() => navigate('viewer', { page: p.number })}>
                  {t('pages.view')}
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
