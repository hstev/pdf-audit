import type { TFunction } from 'i18next';
import { Award, BadgeCheck, Clock, FileSignature, Info, KeyRound, ShieldQuestion } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Message } from '@/core/model/message';
import type { CertificateInfo, SignatureInfo } from '@/core/model/report';
import { useMessage } from '@/i18n/useMessage';
import { formatBytes, formatDateTime, formatNumber } from '@/lib/format';
import {
  Badge,
  Card,
  CodeBlock,
  DataTable,
  EmptyState,
  HelpLink,
  KeyValueList,
  SectionHeader,
  StatusBadge,
  StatusIcon,
  Tabs,
  TreeView,
  WithHelp,
  layout,
  type TreeNode,
} from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';
import sectionStyles from './sections.module.css';
import styles from './SignaturesSection.module.css';

type Translate = TFunction<['report', 'common']>;
type TranslateMessage = (message: Message | null | undefined) => string;

const useT = () => useTranslation(['report', 'common']).t;

export function SignaturesSection() {
  const t = useT();
  const { report } = useReport();
  const info = report.signatures;
  if (!info) return <Unavailable stepId="signatures" what={t('signatures.what')} />;

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('signatures.title')} reference={[iso('§12.8'), { standard: 'cms' }, { standard: 'pades' }]} description={t('signatures.description')} />
      <p className={sectionStyles.callout}>
        <Info aria-hidden="true" />
        <span>{t('signatures.trustNote')}</span>
      </p>

      {info.signatures.length === 0 ? (
        <Card>
          <EmptyState icon={<FileSignature />} title={t('signatures.none')}>
            {t('signatures.noneDetail')}
          </EmptyState>
        </Card>
      ) : (
        info.signatures.map((sig) => <SignatureCard key={sig.index} sig={sig} />)
      )}

      {info.dss.present && (
        <Card title={<WithHelp refs={[iso('§12.8.4.3'), { standard: 'pades' }]}>{t('signatures.dss')}</WithHelp>} description={t('signatures.dssDescription')}>
          <KeyValueList
            columns={2}
            items={[
              { label: t('signatures.dssCertificates'), value: formatNumber(info.dss.certificates) },
              { label: t('signatures.dssOcsps'), value: formatNumber(info.dss.ocsps) },
              { label: t('signatures.dssCrls'), value: formatNumber(info.dss.crls) },
              { label: t('signatures.dssVri'), value: formatNumber(info.dss.vriEntries) },
            ]}
          />
        </Card>
      )}
    </div>
  );
}

function SignatureCard({ sig }: { sig: SignatureInfo }) {
  const t = useT();
  const [tab, setTab] = useState('checks');
  const isTs = sig.kind === 'document-timestamp';
  const title = isTs ? t('signatures.documentTimestamp', { index: sig.index + 1 }) : t('signatures.signature', { index: sig.index + 1 });
  const when = sig.timestamp?.genTime ?? sig.signingTime ?? sig.claimedSigningTime;

  return (
    <article className={styles.card} aria-label={title}>
      <header className={styles.header}>
        <StatusIcon status={sig.overall} size={28} />
        <div className={styles.headerText}>
          <h3 className={styles.title}>
            {title}
            {sig.signerName && <span className={styles.signer}>· {sig.signerName}</span>}
          </h3>
          <p className={styles.subtitle}>
            {when && (
              <span>
                <Clock aria-hidden="true" /> {formatDateTime(when)}{' '}
                {sig.timestamp?.genTime ? t('signatures.fromTimestamp') : t('signatures.claimed')}
              </span>
            )}
            {sig.fieldName && <span>{t('signatures.field', { name: sig.fieldName })}</span>}
            {sig.page && <span>{t('signatures.page', { page: sig.page })}</span>}
            <span>{sig.visible ? t('signatures.visible') : t('signatures.invisible')}</span>
          </p>
        </div>
        <div className={styles.badges}>
          {sig.certification && (
            <Badge tone="accent" icon={<Award />}>
              {t('signatures.certification')}
            </Badge>
          )}
          {isTs && (
            <WithHelp refs={{ standard: 'tsp' }}>
              <Badge tone="info" icon={<Clock />}>
                RFC 3161
              </Badge>
            </WithHelp>
          )}
          <StatusBadge status={sig.overall} label={t(`signatures.overall.${sig.overall}`)} />
        </div>
      </header>

      <div className={styles.body}>
        <Tabs
          label={t('signatures.detailOf', { title })}
          selected={tab}
          onSelect={setTab}
          tabs={[
            { id: 'checks', label: t('signatures.tabs.checks'), count: sig.checks.length, content: <Checks sig={sig} /> },
            { id: 'props', label: t('signatures.tabs.properties'), content: <Properties sig={sig} /> },
            {
              id: 'certs',
              label: t('signatures.tabs.certificates'),
              count: sig.certificates.length,
              content: <CertificateChain certificates={sig.certificates} />,
            },
            ...(sig.timestamp && !isTs ? [{ id: 'ts', label: t('signatures.tabs.timestamp'), content: <Timestamp sig={sig} /> }] : []),
            {
              id: 'attrs',
              label: t('signatures.tabs.attributes'),
              count: sig.signedAttributes.length + sig.unsignedAttributes.length,
              content: <Attributes sig={sig} />,
            },
          ]}
        />
      </div>
    </article>
  );
}

function Checks({ sig }: { sig: SignatureInfo }) {
  const t = useT();
  const tm = useMessage();
  return (
    <ul className={styles.checks} role="list">
      {sig.error && (
        <li className={styles.check}>
          <StatusIcon status="fail" />
          <div>
            <p className={styles.checkLabel}>{t('signatures.parseError')}</p>
            <p className={styles.checkDetail}>{tm(sig.error)}</p>
          </div>
        </li>
      )}
      {sig.checks.map((c) => (
        <li key={c.id} className={styles.check}>
          <StatusIcon status={c.status} />
          <div>
            <p className={styles.checkLabel}>{tm(c.label)}</p>
            <p className={styles.checkDetail}>{tm(c.detail)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Properties({ sig }: { sig: SignatureInfo }) {
  const t = useT();
  const tm = useMessage();
  const [a, b, c, d] = sig.byteRange;
  return (
    <div className={layout.grid2}>
      <KeyValueList
        items={[
          { label: t('signatures.props.signer'), value: sig.signerName },
          { label: t('signatures.props.reason'), value: sig.reason },
          { label: t('signatures.props.location'), value: sig.location },
          { label: t('signatures.props.contact'), value: sig.contactInfo },
          { label: t('signatures.props.claimedTime'), value: sig.claimedSigningTime && formatDateTime(sig.claimedSigningTime) },
          { label: t('signatures.props.signingTime'), value: sig.signingTime && formatDateTime(sig.signingTime) },
          { label: <WithHelp refs={iso('§12.8.2.2')}>{t('signatures.props.certification')}</WithHelp>, value: sig.certification ? tm(sig.certification.label) : null },
          { label: <WithHelp refs={iso('§12.7.5.5')}>{t('signatures.props.lock')}</WithHelp>, value: sig.lockedFields ? tm(sig.lockedFields) : null },
        ]}
      />
      <KeyValueList
        items={[
          { label: t('signatures.props.filter'), value: `${sig.filter ?? '—'} / ${sig.subFilter ?? '—'}`, mono: true },
          { label: t('signatures.props.object'), value: sig.objectRef && `${sig.objectRef} R`, mono: true },
          { label: <WithHelp refs={iso('§12.8.1')}>{t('signatures.props.byteRange')}</WithHelp>, value: sig.byteRange.length ? `[${sig.byteRange.join(' ')}]` : null, mono: true },
          {
            label: t('signatures.props.signedBytes'),
            value:
              sig.byteRange.length === 4 ? t('signatures.props.signedBytesValue', { size: formatBytes(b + d), gap: c - (a + b) }) : null,
          },
          { label: t('signatures.props.revision'), value: sig.revisionIndex !== null ? `${sig.revisionIndex + 1}` : null },
          { label: t('signatures.props.bytesAfter'), value: formatNumber(sig.bytesAfterSignature) },
          { label: t('signatures.props.contentsSize'), value: formatBytes(sig.contentsSize) },
          { label: t('signatures.props.digestAlgorithm'), value: sig.digestAlgorithm },
          { label: t('signatures.props.signatureAlgorithm'), value: sig.signatureAlgorithm },
          { label: t('signatures.props.computedDigest'), value: sig.computedDigest, mono: true, copy: sig.computedDigest ?? undefined },
          { label: t('signatures.props.signedDigest'), value: sig.signedDigest, mono: true, copy: sig.signedDigest ?? undefined },
          { label: <WithHelp refs={{ standard: 'ocsp' }}>{t('signatures.props.revocationArchival')}</WithHelp>, value: yesNo(t, sig.hasRevocationInfoArchival) },
        ]}
      />
    </div>
  );
}

function Timestamp({ sig }: { sig: SignatureInfo }) {
  const t = useT();
  const ts = sig.timestamp!;
  return (
    <div className={layout.stack}>
      <KeyValueList
        items={[
          { label: <WithHelp refs={{ standard: 'tsp' }}>{t('signatures.ts.genTime')}</WithHelp>, value: ts.genTime && formatDateTime(ts.genTime) },
          { label: t('signatures.ts.tsa'), value: ts.tsaName },
          { label: t('signatures.ts.policy'), value: ts.policy, mono: true },
          { label: t('signatures.ts.serial'), value: ts.serialNumber, mono: true },
          { label: t('signatures.ts.hashAlgorithm'), value: ts.hashAlgorithm },
          { label: t('signatures.ts.imprintMatches'), value: yesNo(t, ts.imprintValid) },
          { label: t('signatures.ts.tsaSignatureValid'), value: yesNo(t, ts.signatureValid) },
        ]}
      />
      {ts.certificates.length > 0 && (
        <>
          <h4 className={styles.subheading}>{t('signatures.ts.certificates')}</h4>
          <CertificateChain certificates={ts.certificates} />
        </>
      )}
    </div>
  );
}

function Attributes({ sig }: { sig: SignatureInfo }) {
  const t = useT();
  const tm = useMessage();
  const rows = [
    ...sig.signedAttributes.map((a) => ({ ...a, signed: true })),
    ...sig.unsignedAttributes.map((a) => ({ ...a, signed: false })),
  ];
  return (
    <DataTable
      label={t('signatures.attrs.table')}
      rows={rows}
      rowKey={(r) => `${r.signed}-${r.oid}`}
      emptyMessage={t('signatures.attrs.empty')}
      columns={[
        {
          key: 'kind',
          header: t('signatures.attrs.columns.kind'),
          render: (r) => (
            <Badge tone={r.signed ? 'accent' : 'neutral'}>{r.signed ? t('signatures.attrs.signed') : t('signatures.attrs.unsigned')}</Badge>
          ),
        },
        { key: 'name', header: t('signatures.attrs.columns.name'), render: (r) => tm(r.name) },
        {
          key: 'oid',
          header: <WithHelp refs={{ standard: 'cms', section: '§5.3' }}>{t('signatures.attrs.columns.oid')}</WithHelp>, render: (r) => <code className="muted">{r.oid}</code> },
        { key: 'value', header: t('signatures.attrs.columns.value'), render: (r) => <span className="mono">{tm(r.value)}</span> },
      ]}
    />
  );
}

function yesNo(t: Translate, value: boolean | null) {
  return value === null ? t('common:values.notEvaluated') : value ? t('common:values.yes') : t('common:values.no');
}

/* ---------------- Cadena de certificados como árbol ---------------- */

function CertificateChain({ certificates }: { certificates: CertificateInfo[] }) {
  const t = useT();
  const tm = useMessage();
  if (!certificates.length) return <EmptyState icon={<ShieldQuestion />} title={t('signatures.chain.empty')} />;
  const details = (cert: CertificateInfo, index: number) => certificateDetails(cert, index, t, tm);
  // La lista llega ordenada firmante → emisor → raíz; cada emisor se anida en su certificado.
  const build = (index: number): TreeNode => {
    const cert = certificates[index];
    const next = certificates[index + 1];
    const issuedBy = next && next.subjectText === cert.issuerText;
    const role =
      index === 0
        ? t('signatures.chain.signer')
        : cert.selfSigned
          ? t('signatures.chain.root')
          : cert.isCA
            ? t('signatures.chain.intermediate')
            : '';
    return {
      id: `cert-${index}`,
      icon: cert.isCA ? <BadgeCheck /> : <KeyRound />,
      label: (
        <span>
          <strong>{commonName(cert)}</strong> <span className="muted">{role}</span>
        </span>
      ),
      meta: <ValidityBadge cert={cert} />,
      children: [...details(cert, index), ...(issuedBy ? [build(index + 1)] : [])],
    };
  };
  const roots: TreeNode[] = [build(0)];
  // Certificados que no forman parte de la cadena principal.
  const inChain = new Set<number>();
  for (let i = 0; i < certificates.length; i++) {
    inChain.add(i);
    if (!(certificates[i + 1] && certificates[i + 1].subjectText === certificates[i].issuerText)) break;
  }
  certificates.forEach((cert, i) => {
    if (!inChain.has(i)) {
      roots.push({
        id: `extra-${i}`,
        icon: <KeyRound />,
        label: (
          <span>
            <strong>{commonName(cert)}</strong> <span className="muted">{t('signatures.chain.extra')}</span>
          </span>
        ),
        meta: <ValidityBadge cert={cert} />,
        children: details(cert, i),
      });
    }
  });
  return (
    <div className={layout.stack} style={{ gap: 'var(--space-2)' }}>
      <p className={styles.standardNote}>
        {t('signatures.chain.standard')} <HelpLink refs={{ standard: 'x509' }} />
      </p>
      <TreeView label={t('signatures.chain.label')} nodes={roots} defaultExpandedDepth={1} />
    </div>
  );
}

function commonName(cert: CertificateInfo) {
  return cert.subject.find((a) => a.type === 'CN')?.value ?? cert.subjectText;
}

/** Vigencia a la fecha del análisis (no del renderizado). */
function ValidityBadge({ cert }: { cert: CertificateInfo }) {
  const t = useT();
  const now = Date.parse(useReport().report.generatedAt);
  if (now > Date.parse(cert.notAfter)) return <Badge tone="warning">{t('signatures.chain.expired')}</Badge>;
  if (now < Date.parse(cert.notBefore)) return <Badge tone="warning">{t('signatures.chain.notYetValid')}</Badge>;
  return <Badge tone="success">{t('signatures.chain.valid')}</Badge>;
}

function leaf(id: string, label: string, value: string, mono = false): TreeNode {
  return {
    id,
    label: (
      <span className={styles.leaf}>
        <span className="muted">{label}</span>
        <span className={mono ? 'mono' : undefined}>{value}</span>
      </span>
    ),
  };
}

function certificateDetails(cert: CertificateInfo, index: number, t: Translate, tm: TranslateMessage): TreeNode[] {
  const p = `c${index}`;
  const list = (items: Message[]) => items.map((m) => tm(m)).join(', ') || '—';
  return [
    {
      id: `${p}-subject`,
      label: t('signatures.chain.subject'),
      meta: cert.subject.length,
      children: cert.subject.map((a, i) => leaf(`${p}-s${i}`, `${tm(a.label)} (${a.type})`, a.value)),
    },
    {
      id: `${p}-issuer`,
      label: t('signatures.chain.issuer'),
      meta: cert.issuer.length,
      children: cert.issuer.map((a, i) => leaf(`${p}-i${i}`, `${tm(a.label)} (${a.type})`, a.value)),
    },
    {
      id: `${p}-validity`,
      label: t('signatures.chain.validity'),
      children: [
        leaf(`${p}-nb`, t('signatures.chain.from'), formatDateTime(cert.notBefore)),
        leaf(`${p}-na`, t('signatures.chain.to'), formatDateTime(cert.notAfter)),
      ],
    },
    {
      id: `${p}-key`,
      label: t('signatures.chain.key'),
      children: [
        leaf(
          `${p}-pk`,
          t('signatures.chain.publicKey'),
          `${cert.publicKeyAlgorithm}${cert.publicKeySize ? ` ${cert.publicKeySize} bits` : ''}`,
        ),
        leaf(`${p}-sa`, t('signatures.chain.signatureAlgorithm'), cert.signatureAlgorithm),
        leaf(`${p}-sn`, t('signatures.chain.serial'), cert.serialNumber, true),
        leaf(`${p}-ku`, t('signatures.chain.keyUsage'), list(cert.keyUsage)),
        leaf(`${p}-eku`, t('signatures.chain.extendedKeyUsage'), list(cert.extendedKeyUsage)),
      ],
    },
    {
      id: `${p}-ext`,
      label: t('signatures.chain.extensions'),
      meta: cert.extensions.length,
      children: cert.extensions.map((e, i) => ({
        id: `${p}-e${i}`,
        label: (
          <span>
            {tm(e.name)} {e.critical && <Badge tone="warning">{t('signatures.chain.critical')}</Badge>}
          </span>
        ),
        meta: <code>{e.oid}</code>,
        children: [leaf(`${p}-e${i}v`, t('signatures.chain.value'), tm(e.value), true)],
      })),
    },
    {
      id: `${p}-fp`,
      label: t('signatures.chain.fingerprints'),
      children: [leaf(`${p}-sha256`, 'SHA-256', cert.sha256Fingerprint, true), leaf(`${p}-sha1`, 'SHA-1', cert.sha1Fingerprint, true)],
    },
    {
      id: `${p}-pem`,
      label: t('signatures.chain.pem'),
      children: [{ id: `${p}-pemv`, label: <CodeBlock code={cert.pem} label="PEM" maxHeight={220} /> }],
    },
  ];
}
