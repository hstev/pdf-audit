/**
 * Configuración de i18next. Se importa una vez desde `main.tsx`.
 *
 * El idioma se detecta del navegador la primera vez y se recuerda en
 * localStorage cuando el usuario lo cambia desde la cabecera.
 */

import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { registerFormatters } from './formatters';
import { DEFAULT_LANGUAGE, LANGUAGES, NAMESPACES, resources } from './resources';

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    ns: NAMESPACES,
    defaultNS: 'common',
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: LANGUAGES,
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    interpolation: {
      // React ya escapa el texto; además, los valores no se reinterpretan (skipOnVariables).
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'language',
      caches: ['localStorage'],
    },
    react: { useSuspense: false },
  });

registerFormatters(i18n);

const syncDocumentLanguage = (lng: string) => {
  document.documentElement.lang = lng;
  document.title = `${i18n.t('app.name')} · ${i18n.t('app.tagline')}`;
};
syncDocumentLanguage(i18n.resolvedLanguage ?? DEFAULT_LANGUAGE);
i18n.on('languageChanged', () => syncDocumentLanguage(i18n.resolvedLanguage ?? DEFAULT_LANGUAGE));

export default i18n;
