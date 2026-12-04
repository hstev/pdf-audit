import type { i18n as I18n } from 'i18next';

/** Formateadores propios de interpolación (`{{valor, nombre}}`). */
export function registerFormatters(i18n: I18n) {
  // Las fechas del motor llegan como texto ISO: el formateador estándar espera un Date.
  i18n.services.formatter?.add('datetime', (value: unknown, lng: string | undefined) => {
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) return String(value ?? '');
    return new Intl.DateTimeFormat(lng, { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
  });
}
