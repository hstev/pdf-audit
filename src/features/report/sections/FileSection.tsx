import { useTranslation } from 'react-i18next';
import { formatBytes, formatDateTime } from '@/lib/format';
import { iso } from '@/lib/standards';
import { Card, KeyValueList, SectionHeader, WithHelp, layout } from '@/ui';
import { useReport } from '../ReportContext';

export function FileSection() {
  const { t } = useTranslation(['report', 'common']);
  const { report } = useReport();
  const { file, hashes, structure, metadata } = report;
  const lastTrailer = structure?.revisions.at(-1)?.trailer;

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('file.title')} description={t('file.description')} />
      <div className={layout.grid2}>
        <Card title={t('file.file')}>
          <KeyValueList
            items={[
              { label: t('file.name'), value: file.name, copy: file.name },
              { label: t('file.size'), value: t('file.sizeValue', { size: formatBytes(file.size), bytes: file.size }) },
              { label: t('file.mime'), value: file.mimeType, mono: true },
              { label: t('file.lastModified'), value: file.lastModified ? formatDateTime(file.lastModified) : null },
            ]}
          />
        </Card>
        <Card title={<WithHelp refs={iso('§14.4')}>{t('file.identifiers')}</WithHelp>} description={t('file.identifiersDescription')}>
          <KeyValueList
            items={[
              { label: t('file.permanentId'), value: lastTrailer?.id?.[0], mono: true, copy: lastTrailer?.id?.[0] },
              {
                label: t('file.versionId'),
                value: lastTrailer?.id?.[1],
                mono: true,
                copy: lastTrailer?.id?.[1],
                hint: lastTrailer?.id && lastTrailer.id[0] !== lastTrailer.id[1] ? t('file.idDiffers') : undefined,
              },
              ...(metadata?.fingerprints ?? []).map((fp, i) => ({
                label: t('file.pdfjsFingerprint', { index: i + 1 }),
                value: fp,
                mono: true,
              })),
            ]}
          />
        </Card>
      </div>
      <Card title={<WithHelp refs={[{ standard: 'md5' }, { standard: 'sha' }]}>{t('file.hashes')}</WithHelp>} description={t('file.hashesDescription')}>
        <KeyValueList
          items={(hashes ?? []).map((h) => ({
            label: h.algorithm,
            value: h.hex,
            mono: true,
            copy: h.hex,
            hint: h.algorithm === 'MD5' || h.algorithm === 'SHA-1' ? t('file.compatibilityOnly') : undefined,
          }))}
        />
      </Card>
    </div>
  );
}
