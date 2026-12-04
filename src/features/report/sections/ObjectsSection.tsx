import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/format';
import { Badge, Card, DataTable, SectionHeader, TreeView, WithHelp, layout } from '@/ui';
import { iso } from '@/lib/standards';
import { childrenOf, valueSummary } from '../objects/pdfValueTree';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';

export function ObjectsSection() {
  const { t } = useTranslation(['report', 'common']);
  const { report } = useReport();
  const table = report.objects;

  const rows = useMemo(() => {
    if (!table) return [];
    return Object.values(table.objects).sort((a, b) => {
      const [an, ag] = a.ref.split(' ').map(Number);
      const [bn, bg] = b.ref.split(' ').map(Number);
      return an - bn || ag - bg;
    });
  }, [table]);

  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, [rows]);

  if (!table) return <Unavailable stepId="objects" what={t('objects.what')} />;

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('objects.title')} reference={iso('§7.3 · §7.7')} description={t('objects.description')} />
      {table.truncated && (
        <Badge tone="warning">{t('objects.truncated', { shown: Object.keys(table.objects).length, total: table.count })}</Badge>
      )}
      <div className={layout.chips}>
        {kinds.map(([kind, n]) => (
          <Badge key={kind}>
            {kind}: {formatNumber(n)}
          </Badge>
        ))}
      </div>

      <Card title={<WithHelp refs={iso('§7.5.5 · §7.7.2')}>{t('objects.explorer')}</WithHelp>} description={t('objects.explorerDescription')}>
        <TreeView label={t('objects.explorerTree')} nodes={childrenOf('trailer', table.trailer, table, null)} defaultExpandedDepth={0} />
      </Card>

      <Card title={t('objects.indirect', { count: table.count })} flush>
        <DataTable
          label={t('objects.indirectTable')}
          rows={rows}
          rowKey={(o) => o.ref}
          pageSize={100}
          searchText={(o) => `${o.ref} ${o.kind}`}
          renderExpanded={(o) => (
            <TreeView
              label={t('objects.content', { ref: o.ref })}
              nodes={
                o.value.t === 'dict' || o.value.t === 'stream' || o.value.t === 'array'
                  ? childrenOf(`obj-${o.ref}`, o.value, table, o.value.t === 'stream' ? o.ref : null)
                  : [{ id: 'v', label: <span className="mono">{valueSummary(o.value)}</span> }]
              }
            />
          )}
          columns={[
            {
              key: 'ref',
              header: t('objects.columns.object'),
              render: (o) => <code>{o.ref} obj</code>,
              sortValue: (o) => Number(o.ref.split(' ')[0]),
              width: '120px',
            },
            { key: 'kind', header: t('objects.columns.type'), render: (o) => o.kind, sortValue: (o) => o.kind },
            { key: 'summary', header: t('objects.columns.summary'), render: (o) => <span className="mono muted">{valueSummary(o.value)}</span> },
          ]}
        />
      </Card>
    </div>
  );
}
