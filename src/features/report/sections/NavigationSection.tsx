import { Bookmark, Layers, Paperclip } from 'lucide-react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import type { OutlineNode } from '@/core/model/report';
import { formatBytes, formatNumber } from '@/lib/format';
import { Badge, Card, DataTable, EmptyState, KeyValueList, SectionHeader, TreeView, WithHelp, layout, type TreeNode } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';

export function NavigationSection() {
  const { t } = useTranslation(['report', 'common']);
  const { report } = useReport();
  const nav = report.navigation;
  if (!nav) return <Unavailable stepId="navigation" what={t('navigation.what')} />;

  return (
    <div className={layout.stack}>
      <SectionHeader
        title={t('navigation.title')}
        reference={iso('§12.3 · §7.11 · §8.11')}
        description={t('navigation.description')}
      />
      <Card title={<WithHelp refs={iso('§12.3.3')}>{t('navigation.outline')}</WithHelp>} description={t('navigation.outlineDescription')}>
        {nav.outline.length ? (
          <TreeView label={t('navigation.outline')} nodes={nav.outline.map(toNode)} defaultExpandedDepth={1} />
        ) : (
          <EmptyState icon={<Bookmark />} title={t('navigation.noOutline')} />
        )}
      </Card>

      <Card title={<WithHelp refs={iso('§7.11.4')}>{t('navigation.attachments')}</WithHelp>} flush>
        <DataTable
          label={t('navigation.attachments')}
          rows={nav.attachments}
          rowKey={(a) => a.filename}
          emptyMessage={t('navigation.noAttachments')}
          columns={[
            {
              key: 'name',
              header: t('navigation.attachmentColumns.file'),
              render: (a) => (
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <Paperclip size={14} aria-hidden="true" /> {a.filename}
                </span>
              ),
            },
            { key: 'desc', header: t('navigation.attachmentColumns.description'), render: (a) => a.description ?? '—' },
            { key: 'type', header: t('navigation.attachmentColumns.type'), render: (a) => a.mimeType ?? '—' },
            { key: 'size', header: t('navigation.attachmentColumns.size'), align: 'end', render: (a) => formatBytes(a.size) },
            { key: 'hash', header: 'SHA-256', render: (a) => <span className="mono">{a.sha256 ?? '—'}</span> },
          ]}
        />
      </Card>

      <div className={layout.grid2}>
        <Card title={<WithHelp refs={iso('§8.11')}>{t('navigation.layers')}</WithHelp>} flush>
          <DataTable
            label={t('navigation.layersTable')}
            rows={nav.layers}
            rowKey={(l) => l.id}
            emptyMessage={t('navigation.noLayers')}
            columns={[
              {
                key: 'name',
                header: t('navigation.layerColumns.name'),
                render: (l) => (
                  <span style={{ display: 'inline-flex', gap: 6 }}>
                    <Layers size={14} aria-hidden="true" />
                    {l.name || <span className="muted">{t('common:values.unnamed')}</span>}
                  </span>
                ),
              },
              {
                key: 'vis',
                header: t('navigation.layerColumns.visible'),
                render: (l) => (l.visible ? <Badge tone="success">{t('common:values.yes')}</Badge> : <Badge>{t('common:values.no')}</Badge>),
              },
              { key: 'intent', header: t('navigation.layerColumns.intent'), render: (l) => l.intent ?? '—' },
            ]}
          />
        </Card>
        <Card title={t('navigation.other')}>
          <KeyValueList
            items={[
              { label: <WithHelp refs={iso('§12.3.2.4')}>{t('navigation.namedDestinations')}</WithHelp>, value: formatNumber(nav.namedDestinations) },
              {
                label: <WithHelp refs={iso('§12.4.2')}>{t('navigation.pageLabels')}</WithHelp>,
                value: nav.pageLabels
                  ? nav.pageLabels.slice(0, 12).join(', ') + (nav.pageLabels.length > 12 ? '…' : '')
                  : t('navigation.notDefined'),
              },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}

function toNode(node: OutlineNode): TreeNode {
  return {
    id: node.id,
    icon: <Bookmark />,
    label: (
      <span style={{ fontWeight: node.bold ? 600 : undefined, fontStyle: node.italic ? 'italic' : undefined }}>{node.title || <span className="muted">{i18next.t('common:values.untitled')}</span>}</span>
    ),
    meta: node.url ? <span className="mono">{node.url}</span> : node.destination ? <span className="mono">{node.destination}</span> : undefined,
    children: node.children.length ? node.children.map(toNode) : undefined,
  };
}
