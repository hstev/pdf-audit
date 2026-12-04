import type { ReactNode } from 'react';
import type { StandardRef } from '@/lib/standards';
import { StandardReference } from './StandardReference';
import styles from './SectionHeader.module.css';

interface SectionHeaderProps {
  title: string;
  description?: ReactNode;
  /** Normas que describen el contenido (p. ej. ISO 32000-2 §12.8), con enlace a la fuente. */
  reference?: StandardRef | StandardRef[];
  actions?: ReactNode;
}

export function SectionHeader({ title, description, reference, actions }: SectionHeaderProps) {
  return (
    <header className={styles.header}>
      <div>
        <h2 className={styles.title} tabIndex={-1} data-section-title>
          {title}
        </h2>
        {(description || reference) && (
          <p className={styles.description}>
            {description}
            {reference && (
              <span className={styles.reference}>
                <StandardReference refs={reference} />
              </span>
            )}
          </p>
        )}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
