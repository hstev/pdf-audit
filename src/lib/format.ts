/**
 * Formato de valores para la interfaz según el idioma activo de i18next.
 * Las funciones leen el idioma en cada llamada: los componentes que las usan
 * se vuelven a renderizar al cambiar de idioma (useTranslation o el contexto
 * del informe).
 */

import i18next from 'i18next';

const locale = () => i18next.resolvedLanguage ?? i18next.language ?? 'es';

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();
function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(key: string, create: () => T): T {
  const id = `${locale()}|${key}`;
  let format = cache.get(id) as T | undefined;
  if (!format) {
    format = create();
    cache.set(id, format);
  }
  return format;
}

const numberFormat = () => cached('number', () => new Intl.NumberFormat(locale()));
const decimalFormat = (digits: number) =>
  cached(`decimal-${digits}`, () => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }));
const dateTimeFormat = () =>
  cached('datetime', () => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'medium' }));

export function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : numberFormat().format(value);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${numberFormat().format(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${decimalFormat(value < 10 ? 2 : 1).format(value)} ${units[unit]}`;
}

export function formatDateTime(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateTimeFormat().format(date);
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${numberFormat().format(ms)} ms`;
  return `${decimalFormat(1).format(ms / 1000)} s`;
}

export function formatPercent(fraction: number): string {
  return new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 }).format(fraction);
}

/** Medidas de página en puntos → milímetros y nombre de formato conocido. */
const PAPER_SIZES = [
  ['A3', 297, 420],
  ['A4', 210, 297],
  ['A5', 148, 210],
  ['letter', 215.9, 279.4],
  ['legal', 215.9, 355.6],
  ['tabloid', 279.4, 431.8],
] as const;

export function describePageSize(widthPt: number, heightPt: number): string {
  const w = (widthPt * 25.4) / 72;
  const h = (heightPt * 25.4) / 72;
  const [short, long] = w < h ? [w, h] : [h, w];
  const match = PAPER_SIZES.find(([, pw, ph]) => Math.abs(pw - short) < 2 && Math.abs(ph - long) < 2);
  const mm = `${Math.round(w)} × ${Math.round(h)} mm`;
  if (!match) return mm;
  const orientation = i18next.t(w > h ? 'format.landscape' : 'format.portrait');
  return `${i18next.t(`format.paper.${match[0]}`)} ${orientation} · ${mm}`;
}
