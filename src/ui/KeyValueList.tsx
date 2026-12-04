import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { CopyButton } from './CopyButton';
import styles from './KeyValueList.module.css';

export interface KeyValueItem {
  label: ReactNode;
  value: ReactNode;
  /** Texto a copiar; si se indica, aparece un botón de copiar. */
  copy?: string;
  mono?: boolean;
  hint?: ReactNode;
}

export function KeyValueList({ items, columns = 1 }: { items: KeyValueItem[]; columns?: 1 | 2 }) {
  return (
    <dl className={cx(styles.list, columns === 2 && styles.twoColumns)}>
      {items.map((item, i) => (
        <div key={i} className={styles.row}>
          <dt className={styles.label}>
            {item.label}
            {item.hint && <span className={styles.hint}>{item.hint}</span>}
          </dt>
          <dd className={cx(styles.value, item.mono && 'mono')}>
            <span className={styles.text}>{isEmpty(item.value) ? <span className="muted">—</span> : item.value}</span>
            {item.copy && <CopyButton value={item.copy} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function isEmpty(value: ReactNode) {
  return value === null || value === undefined || value === '';
}
