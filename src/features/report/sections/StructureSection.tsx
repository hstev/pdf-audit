import { Clock, Download, FileSignature, ShieldCheck } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { RevisionInfo, SignatureInfo } from '@/core/model/report';
import { useMessage } from '@/i18n/useMessage';
import { downloadBlob, baseName } from '@/lib/download';
import { formatBytes, formatDateTime, formatNumber } from '@/lib/format';
import { Badge, Button, Card, DataTable, KeyValueList, SectionHeader, TreeView, WithHelp, layout, type Tone } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';
import styles from './StructureSection.module.css';

const RISK_TONE: Record<string, Tone> = { none: 'neutral', low: 'info', medium: 'warning', high: 'danger' };

export function StructureSection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report, file } = useReport();
  const s = report.structure;
  if (!s) return <Unavailable stepId="structure" what={t('structure.what')} />;

  const download = (rev: RevisionInfo) => {
    downloadBlob(file.slice(0, rev.endOffset, 'application/pdf'), `${baseName(file.name)}.revision-${rev.index + 1}.pdf`);
  };

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('structure.title')} reference={iso('§7.5')} description={t('structure.description')} />

      <div className={layout.grid2}>
        <Card title={<WithHelp refs={iso('§7.5.2')}>{t('structure.syntax')}</WithHelp>}>
          <KeyValueList
            items={[
              {
                label: t('structure.headerVersion'),
                value: s.headerVersion ? `%PDF-${s.headerVersion}` : t('structure.notFound'),
                mono: true,
              },
              { label: t('structure.catalogVersion'), value: s.catalogVersion, mono: true },
              { label: t('structure.effectiveVersion'), value: s.effectiveVersion },
              {
                label: t('structure.headerOffset'),
                value:
                  s.headerOffset === null
                    ? null
                    : s.headerOffset === 0
                      ? t('structure.byteZero')
                      : t('structure.byteWithPrefix', { offset: s.headerOffset }),
              },
              {
                label: t('structure.binaryComment'),
                value: yesNo(t, s.hasBinaryComment),
                hint: t('structure.binaryCommentHint'),
              },
              { label: t('structure.linearized'), value: yesNo(t, s.linearized) },
            ]}
          />
        </Card>
        <Card title={<WithHelp refs={iso('§7.5.7')}>{t('structure.body')}</WithHelp>}>
          <KeyValueList
            items={[
              { label: t('structure.definitions'), value: formatNumber(s.totalObjectDefinitions), hint: t('structure.definitionsHint') },
              { label: t('structure.finalObjects'), value: formatNumber(report.objects?.count) },
              { label: t('structure.objectStreams'), value: formatNumber(s.objectStreams) },
              { label: t('structure.xrefStreams'), value: formatNumber(s.xrefStreams) },
              { label: t('structure.revisions'), value: formatNumber(s.revisions.length) },
              { label: t('structure.trailingBytes'), value: formatNumber(s.trailingBytes) },
            ]}
          />
        </Card>
      </div>

      <Card
        title={<WithHelp refs={iso('§7.5.6')}>{t('structure.revisionsTitle')}</WithHelp>}
        description={`${t('structure.revisionsDescription')} ${t('structure.dates.note')}`}
      >
        <ol className={styles.timeline} role="list">
          {s.revisions.map((rev) => (
            <li key={rev.index} className={styles.revision}>
              <div className={styles.marker} aria-hidden="true">
                {rev.index + 1}
              </div>
              <div className={styles.revBody}>
                <div className={styles.revHeader}>
                  <h4>
                    {rev.index === 0 ? t('structure.original') : t('structure.update', { index: rev.index })}
                    {rev.index === s.revisions.length - 1 && s.revisions.length > 1 && (
                      <Badge tone="accent">{t('structure.current')}</Badge>
                    )}
                  </h4>
                  <div className={styles.revBadges}>
                    {rev.signatureIndexes.map((i) => (
                      <Badge key={i} tone="success" icon={<FileSignature />}>
                        {t('structure.signatureBadge', { index: i + 1 })}
                      </Badge>
                    ))}
                  </div>
                  <Button size="sm" icon={<Download />} onClick={() => download(rev)}>
                    {t('structure.download')}
                  </Button>
                </div>
                <RevisionDate revision={rev} signatures={report.signatures?.signatures ?? []} />
                <p className={styles.revMeta}>
                  {t('structure.revisionMeta', {
                    start: rev.startOffset,
                    end: rev.endOffset,
                    size: formatBytes(rev.byteLength),
                    count: rev.definedObjects.length,
                    xref: xrefLabel(t, rev),
                  })}
                </p>
                <TreeView
                  label={t('structure.revisionDetail', { index: rev.index + 1 })}
                  nodes={[
                    {
                      id: 'trailer',
                      label: 'Trailer',
                      meta: rev.trailer?.prev !== null && rev.trailer?.prev !== undefined ? `/Prev ${rev.trailer.prev}` : undefined,
                      children: rev.trailer
                        ? [
                            ['/Size', rev.trailer.size],
                            ['/Root', rev.trailer.root && `${rev.trailer.root} R`],
                            ['/Info', rev.trailer.info && `${rev.trailer.info} R`],
                            ['/Encrypt', rev.trailer.encrypt && `${rev.trailer.encrypt} R`],
                            ['/Prev', rev.trailer.prev],
                            ['/XRefStm', rev.trailer.xrefStm],
                            ['/ID', rev.trailer.id?.join(' · ')],
                            ['startxref', rev.startxref],
                          ]
                            .filter(([, v]) => v !== null && v !== undefined)
                            .map(([k, v]) => ({ id: String(k), label: <code>{k}</code>, meta: <span className="mono">{String(v)}</span> }))
                        : [{ id: 'none', label: <span className="muted">{t('structure.trailerUnreadable')}</span> }],
                    },
                    {
                      id: 'objects',
                      label: t('structure.definedObjects'),
                      meta: formatNumber(rev.definedObjects.length),
                      children: [
                        {
                          id: 'list',
                          label: <span className={styles.objects}>{rev.definedObjects.slice(0, 2000).map((o) => `${o} obj`).join(' · ')}</span>,
                        },
                      ],
                    },
                    {
                      id: 'hash',
                      label: t('structure.revisionHash'),
                      children: [{ id: 'h', label: <span className="mono">{rev.sha256 ?? '—'}</span> }],
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card title={t('structure.keywords')} description={t('structure.keywordsDescription')} flush>
        <DataTable
          label={t('structure.keywordsTable')}
          rows={s.keywords}
          rowKey={(k) => k.keyword}
          pageSize={100}
          columns={[
            { key: 'kw', header: t('structure.columns.name'), render: (k) => <code>{k.keyword}</code>, sortValue: (k) => k.keyword },
            { key: 'desc', header: t('structure.columns.description'), render: (k) => tm(k.description) },
            {
              key: 'raw',
              header: t('structure.columns.raw'),
              align: 'end',
              render: (k) => formatNumber(k.raw),
              sortValue: (k) => k.raw,
            },
            {
              key: 'obj',
              header: t('structure.columns.inObjects'),
              align: 'end',
              render: (k) => formatNumber(k.inObjects),
              sortValue: (k) => k.inObjects,
            },
            {
              key: 'risk',
              header: t('structure.columns.risk'),
              render: (k) =>
                k.raw + (k.inObjects ?? 0) > 0 ? (
                  <Badge tone={RISK_TONE[k.risk]}>{t(`structure.risk.${k.risk}`)}</Badge>
                ) : (
                  <span className="muted">—</span>
                ),
            },
          ]}
        />
      </Card>

      {s.linearizationDict && (
        <Card title={<WithHelp refs={iso('Annex F')}>{t('structure.linearization')}</WithHelp>}>
          <KeyValueList items={Object.entries(s.linearizationDict).map(([k, v]) => ({ label: `/${k}`, value: v, mono: true }))} />
        </Card>
      )}
    </div>
  );
}

function xrefLabel(t: TFunction<['report', 'common']>, rev: RevisionInfo): string {
  const kind = t(`structure.xref.${rev.xrefKind}`);
  return rev.xrefEntries !== null ? t('structure.xref.withEntries', { kind, count: rev.xrefEntries }) : kind;
}

function yesNo(t: TFunction<['report', 'common']>, value: boolean): string {
  return value ? t('common:values.yes') : t('common:values.no');
}

type DateSource = 'timestamp' | 'signingTime' | 'claimed' | 'modified' | 'created';

/**
 * Fecha más fiable de una revisión: la de la firma que la cierra (sello de
 * tiempo, signingTime o /M) o, si no hay firma, la del diccionario Info.
 */
function revisionDate(
  revision: RevisionInfo,
  signatures: SignatureInfo[],
): { iso: string; source: DateSource; verified: boolean } | null {
  for (const index of revision.signatureIndexes) {
    const sig = signatures.find((s) => s.index === index);
    if (!sig) continue;
    const ts = sig.timestamp;
    if (ts?.genTime) return { iso: ts.genTime, source: 'timestamp', verified: !!ts.signatureValid && !!ts.imprintValid };
    if (sig.signingTime) return { iso: sig.signingTime, source: 'signingTime', verified: false };
    if (sig.claimedSigningTime) return { iso: sig.claimedSigningTime, source: 'claimed', verified: false };
  }
  const info = revision.infoDates;
  if (!info) return null;
  // La original se fecha por su creación; las actualizaciones, por la última modificación.
  const order: DateSource[] = revision.index === 0 ? ['created', 'modified'] : ['modified', 'created'];
  for (const source of order) {
    const iso = info[source as 'created' | 'modified'];
    if (iso) return { iso, source, verified: false };
  }
  return null;
}

function RevisionDate({ revision, signatures }: { revision: RevisionInfo; signatures: SignatureInfo[] }) {
  const { t } = useTranslation(['report', 'common']);
  const date = revisionDate(revision, signatures);
  if (!date) {
    return (
      <p className={styles.revDate}>
        <Clock aria-hidden="true" />
        <span className="muted">{t('structure.dates.none')}</span>
      </p>
    );
  }
  return (
    <p className={styles.revDate}>
      <Clock aria-hidden="true" />
      <time dateTime={date.iso}>{formatDateTime(date.iso)}</time>
      <span className="muted">· {t(`structure.dates.${date.source}`)}</span>
      {date.verified && (
        <Badge tone="success" icon={<ShieldCheck />}>
          {t('structure.dates.timestampVerified')}
        </Badge>
      )}
    </p>
  );
}
