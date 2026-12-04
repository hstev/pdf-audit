import { CircleCheck, CircleX, Code, Lock, LockOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMessage } from '@/i18n/useMessage';
import { Badge, Card, CodeBlock, DataTable, EmptyState, KeyValueList, SectionHeader, WithHelp, layout } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';
import styles from './sections.module.css';

const RISKY_ACTIONS = new Set(['JavaScript', 'Launch', 'SubmitForm', 'ImportData', 'GoToR', 'GoToE', 'RichMediaExecute']);

export function SecuritySection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report } = useReport();
  const sec = report.security;
  if (!sec) return <Unavailable stepId="security" what={t('security.what')} />;
  const enc = sec.encryption;
  const yesNo = (value: boolean) => (value ? t('common:values.yes') : t('common:values.no'));
  const method = enc ? (enc.method === 'Identity' ? t('security.identity') : (enc.method ?? t('security.unknownMethod'))) : null;
  const actions = sec.actions.map((a, i) => ({
    ...a,
    i,
    locationText: tm(a.location),
    targetText: a.targetEncrypted ? t('common:values.encrypted') : a.target,
  }));

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('security.title')} reference={iso('§7.6 · §12.6')} description={t('security.description')} />
      <div className={layout.grid2}>
        <Card
          title={
            <>
              {sec.encrypted ? <Lock aria-hidden="true" size={18} /> : <LockOpen aria-hidden="true" size={18} />}{' '}
              <WithHelp refs={iso('§7.6')}>{t('security.encryption')}</WithHelp>
            </>
          }
        >
          {enc ? (
            <KeyValueList
              items={[
                { label: t('security.method'), value: method },
                { label: t('security.filter'), value: enc.filter, mono: true },
                { label: 'SubFilter', value: enc.subFilter, mono: true },
                { label: t('security.versionRevision'), value: `V ${enc.version ?? '?'} · R ${enc.revision ?? '?'}` },
                { label: t('security.keyLength'), value: enc.keyLength ? t('security.bits', { count: enc.keyLength }) : null },
                { label: t('security.encryptMetadata'), value: yesNo(enc.encryptMetadata) },
                { label: t('security.openPassword'), value: sec.passwordProtected ? t('security.userPassword') : t('common:values.no') },
                { label: t('security.rawP'), value: enc.rawP, mono: true },
              ]}
            />
          ) : (
            <EmptyState icon={<LockOpen />} title={t('security.notEncrypted')} />
          )}
        </Card>
        <Card title={<WithHelp refs={iso('§7.6.4.2')}>{t('security.permissions')}</WithHelp>} description={enc ? t('security.permissionsFromP') : t('security.permissionsNoEncryption')}>
          <ul className={styles.list} role="list">
            {sec.permissions.map((p) => (
              <li key={p.key} className={styles.permission}>
                {p.allowed ? (
                  <CircleCheck size={18} color="var(--success)" aria-label={t('security.allowed')} role="img" />
                ) : (
                  <CircleX size={18} color="var(--danger)" aria-label={t('security.denied')} role="img" />
                )}
                {tm(p.label)}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title={<WithHelp refs={iso('§12.6.4.17')}>{t('security.javascript')}</WithHelp>} description={t('security.javascriptDescription')}>
        {sec.scripts.length ? (
          <div className={layout.stack}>
            {sec.scripts.map((s, i) => (
              <div key={i} className={layout.stack} style={{ gap: 'var(--space-2)' }}>
                <div className={layout.chips}>
                  <Badge tone="danger" icon={<Code />}>
                    {tm(s.trigger)}
                  </Badge>
                  <Badge>{tm(s.location)}</Badge>
                </div>
                <CodeBlock
                  code={s.code ? s.code + (s.truncated ? `\n${t('common:values.truncated')}` : '') : t('security.noCode')}
                  label={t('security.script', { index: i + 1 })}
                  maxHeight={260}
                />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Code />} title={t('security.noJavascript')} />
        )}
      </Card>

      <Card title={<WithHelp refs={iso('§12.6')}>{t('security.actions')}</WithHelp>} description={t('security.actionsDescription')} flush>
        <DataTable
          label={t('security.actions')}
          rows={actions}
          rowKey={(a) => String(a.i)}
          searchText={(a) => `${a.type} ${a.locationText} ${a.targetText ?? ''}`}
          emptyMessage={t('security.noActions')}
          columns={[
            {
              key: 'type',
              header: t('security.columns.type'),
              render: (a) => <Badge tone={RISKY_ACTIONS.has(a.type) ? 'warning' : 'neutral'}>/{a.type}</Badge>,
              sortValue: (a) => a.type,
            },
            { key: 'loc', header: t('security.columns.location'), render: (a) => a.locationText, sortValue: (a) => a.locationText },
            { key: 'target', header: t('security.columns.target'), render: (a) => <span className="mono">{a.targetText ?? '—'}</span> },
          ]}
        />
      </Card>

      {sec.externalUris.length > 0 && (
        <Card title={t('security.externalLinks')} description={t('security.externalLinksDescription')}>
          <ul className={styles.list} role="list">
            {sec.externalUris.map((u) => (
              <li key={u} className="mono">
                {u}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
