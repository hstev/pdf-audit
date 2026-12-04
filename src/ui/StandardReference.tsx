import { CircleHelp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { STANDARDS, refText, type StandardRef } from '@/lib/standards';
import styles from './StandardReference.module.css';

/** Icono (?) que abre la norma citada en una pestaña nueva. */
export function HelpLink({ refs }: { refs: StandardRef | StandardRef[] }) {
  const { t } = useTranslation();
  const list = Array.isArray(refs) ? refs : [refs];
  return (
    <>
      {list.map((ref) => {
        const text = refText(ref);
        const label = t('ui.standardHelp', { ref: text });
        return (
          <a
            key={text}
            className={styles.help}
            href={STANDARDS[ref.standard].url}
            target="_blank"
            rel="noopener noreferrer"
            title={label}
            aria-label={label}
          >
            <CircleHelp aria-hidden="true" />
          </a>
        );
      })}
    </>
  );
}

/** Cita visible («ISO 32000-2 §12.8») seguida de su enlace de ayuda. */
export function StandardReference({ refs }: { refs: StandardRef | StandardRef[] }) {
  const list = Array.isArray(refs) ? refs : [refs];
  return (
    <span className={styles.list}>
      {list.map((ref) => (
        <span key={refText(ref)} className={styles.reference}>
          {refText(ref)}
          <HelpLink refs={ref} />
        </span>
      ))}
    </span>
  );
}

/** Texto con un icono de ayuda al final (títulos de tarjetas, etiquetas…). */
export function WithHelp({ children, refs }: { children: React.ReactNode; refs: StandardRef | StandardRef[] }) {
  return (
    <span className={styles.withHelp}>
      {children}
      <HelpLink refs={refs} />
    </span>
  );
}
