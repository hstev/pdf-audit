import { FileSearch, FileSignature, GitBranch, Lock, ShieldCheck, Upload } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { iso } from '@/lib/standards';
import { HelpLink } from '@/ui';
import styles from './UploadScreen.module.css';

const CAPABILITIES = [
  { id: 'signatures', icon: <FileSignature /> },
  { id: 'revisions', icon: <GitBranch /> },
  { id: 'structure', icon: <FileSearch /> },
  { id: 'risks', icon: <ShieldCheck /> },
] as const;

export function UploadScreen({ onFile }: { onFile: (file: File) => void }) {
  const { t } = useTranslation();
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const depth = useRef(0);

  const accept = (file: File | undefined) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError(t('upload.notPdf', { name: file.name }));
      return;
    }
    setError(null);
    onFile(file);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    accept(event.dataTransfer.files[0]);
  };

  return (
    <div className={styles.screen}>
      <div className={styles.intro}>
        <h1 className={styles.title}>{t('upload.title')}</h1>
        <p className={styles.lead}>
          {t('upload.lead')} <HelpLink refs={iso()} />
        </p>
      </div>

      <label
        htmlFor={inputId}
        className={cx(styles.dropzone, dragging && styles.dragging)}
        onDragEnter={(e) => {
          e.preventDefault();
          depth.current++;
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          depth.current--;
          if (depth.current <= 0) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <span className={styles.dropIcon} aria-hidden="true">
          <Upload />
        </span>
        <span className={styles.dropTitle}>{dragging ? t('upload.dropRelease') : t('upload.dropHere')}</span>
        <span className={styles.dropHint}>
          {t('upload.browsePrefix')} <span className={styles.browse}>{t('upload.browse')}</span> {t('upload.browseSuffix')}
        </span>
        <input
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          className="visually-hidden"
          onChange={(e) => {
            accept(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <p className={styles.privacy}>
        <Lock aria-hidden="true" />
        {t('upload.privacy')}
      </p>

      <ul className={styles.capabilities} role="list">
        {CAPABILITIES.map((c) => (
          <li key={c.id} className={styles.capability}>
            <span className={styles.capIcon} aria-hidden="true">
              {c.icon}
            </span>
            <div>
              <h2 className={styles.capTitle}>{t(`upload.capabilities.${c.id}.title`)}</h2>
              <p className={styles.capText}>{t(`upload.capabilities.${c.id}.text`)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
