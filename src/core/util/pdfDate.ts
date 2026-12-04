/**
 * Fechas PDF (ISO 32000-2 §7.9.4): D:YYYYMMDDHHmmSSOHH'mm'
 * Todos los campos después del año son opcionales.
 */
const PDF_DATE = /^D?:?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+-])?(\d{2})?'?(\d{2})?'?/;

export function parsePdfDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = PDF_DATE.exec(raw.trim());
  if (!match) {
    const fallback = Date.parse(raw);
    return Number.isNaN(fallback) ? null : new Date(fallback).toISOString();
  }
  const [, y, mo = '01', d = '01', h = '00', mi = '00', s = '00', tz, tzh = '00', tzm = '00'] = match;
  const offset = !tz || tz === 'Z' || tz === 'z' ? 'Z' : `${tz}${tzh}:${tzm}`;
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${offset}`;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
