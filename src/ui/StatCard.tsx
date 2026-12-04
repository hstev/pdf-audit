import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import type { Tone } from './Badge';
import styles from './StatCard.module.css';

interface StatCardProps {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  onClick?: () => void;
}

export function StatCard({ label, value, detail, icon, tone = 'neutral', onClick }: StatCardProps) {
  const content = (
    <>
      <div className={styles.top}>
        <span className={styles.label}>{label}</span>
        {icon && <span className={cx(styles.icon, styles[tone])} aria-hidden="true">{icon}</span>}
      </div>
      <div className={styles.value}>{value}</div>
      {detail && <div className={styles.detail}>{detail}</div>}
    </>
  );
  return onClick ? (
    <button type="button" className={cx(styles.card, styles.clickable)} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className={styles.card}>{content}</div>
  );
}
