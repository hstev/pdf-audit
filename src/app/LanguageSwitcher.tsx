import { Languages } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, type Language } from '@/i18n/resources';
import styles from './LanguageSwitcher.module.css';

/** Selector de idioma de la interfaz (select nativo, accesible por teclado). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const id = useId();
  const current = (i18n.resolvedLanguage ?? 'es') as Language;
  return (
    <div className={styles.switcher}>
      <label htmlFor={id} className="visually-hidden">
        {t('app.language')}
      </label>
      <Languages aria-hidden="true" className={styles.icon} />
      <select id={id} className={styles.select} value={current} onChange={(e) => void i18n.changeLanguage(e.target.value)}>
        {LANGUAGES.map((lng) => (
          <option key={lng} value={lng} lang={lng}>
            {t(`languages.${lng}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
