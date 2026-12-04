/**
 * Normas citadas en la interfaz y dónde consultarlas. Se enlaza a la fuente
 * oficial o, si la hay, a la edición de libre acceso (p. ej. ISO 32000-2 vía
 * PDF Association).
 */
export const STANDARDS = {
  pdf: { name: 'ISO 32000-2', url: 'https://pdfa.org/sponsored-standards' },
  pdfa: { name: 'ISO 19005 (PDF/A)', url: 'https://pdfa.org/resource/iso-19005-pdfa/' },
  pdfua: { name: 'ISO 14289 (PDF/UA)', url: 'https://pdfa.org/sponsored-standards' },
  xmp: { name: 'XMP (ISO 16684-1)', url: 'https://developer.adobe.com/xmp/docs/' },
  pades: { name: 'ETSI EN 319 142-1 (PAdES)', url: 'https://www.etsi.org/deliver/etsi_en/319100_319199/31914201/' },
  cms: { name: 'RFC 5652 (CMS)', url: 'https://www.rfc-editor.org/rfc/rfc5652' },
  x509: { name: 'RFC 5280 (X.509)', url: 'https://www.rfc-editor.org/rfc/rfc5280' },
  tsp: { name: 'RFC 3161', url: 'https://www.rfc-editor.org/rfc/rfc3161' },
  ocsp: { name: 'RFC 6960 (OCSP)', url: 'https://www.rfc-editor.org/rfc/rfc6960' },
  sha: { name: 'FIPS 180-4 (SHA)', url: 'https://csrc.nist.gov/pubs/fips/180-4/upd1/final' },
  md5: { name: 'RFC 1321 (MD5)', url: 'https://www.rfc-editor.org/rfc/rfc1321' },
} as const;

export type StandardId = keyof typeof STANDARDS;

/** Cita de una norma: la norma y, opcionalmente, la sección o anexo. */
export interface StandardRef {
  standard: StandardId;
  section?: string;
}

/** Atajo para citar ISO 32000-2, la norma más usada: `iso('§12.8')`. */
export const iso = (section?: string): StandardRef => ({ standard: 'pdf', section });

export function refText(ref: StandardRef): string {
  const { name } = STANDARDS[ref.standard];
  return ref.section ? `${name} ${ref.section}` : name;
}
