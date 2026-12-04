import { cx } from '@/lib/cx';
import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  /** 0..1; null para estado indeterminado. */
  value: number | null;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** Barra de progreso nativa (<progress>) con estilo propio. */
export function ProgressBar({ value, label, size = 'md', className }: ProgressBarProps) {
  return (
    <progress
      className={cx(styles.progress, styles[size], className)}
      aria-label={label}
      max={1}
      {...(value === null ? {} : { value: Math.min(1, Math.max(0, value)) })}
    />
  );
}

export function Spinner({ label, size = 20 }: { label: string; size?: number }) {
  return <progress className={styles.spinner} aria-label={label} style={{ ['--size' as string]: `${size}px` }} />;
}
