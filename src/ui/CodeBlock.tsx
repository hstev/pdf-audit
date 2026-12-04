import { useTranslation } from 'react-i18next';
import { CopyButton } from './CopyButton';
import styles from './CodeBlock.module.css';

export function CodeBlock({ code, label, maxHeight = 360 }: { code: string; label: string; maxHeight?: number }) {
  const { t } = useTranslation();
  return (
    <div className={styles.block}>
      <div className={styles.header}>
        <span>{label}</span>
        <CopyButton value={code} label={t('ui.copyWhat', { what: label.toLowerCase() })} />
      </div>
      <pre className={styles.pre} style={{ maxHeight }} tabIndex={0} aria-label={label}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
