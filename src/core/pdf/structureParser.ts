/**
 * Análisis de la sintaxis de archivo PDF a nivel de bytes
 * (ISO 32000-2 §7.5: cabecera, cuerpo, tabla xref, trailer y
 * actualizaciones incrementales).
 *
 * No depende de ninguna librería PDF para que el resultado refleje lo que
 * realmente está escrito en el archivo, incluso si está dañado.
 */

import { parsePdfDate } from '../util/pdfDate';
import { msg, type Message } from '../model/message';
import type {
  KeywordCount,
  RevisionInfo,
  StructureInfo,
  TrailerSummary,
  XrefKind,
} from '../model/report';
import { asciiBytes, bytesToLatin1, findAllBytes } from '../util/bytes';

const EOF_MARKER = asciiBytes('%%EOF');

interface KeywordSpec {
  keyword: string;
  description: Message;
  risk: KeywordCount['risk'];
}

/** Nombres relevantes para auditoría (inspirado en la tabla de pdfid). */
export const AUDIT_KEYWORDS: readonly KeywordSpec[] = [
  { keyword: '/Page', description: msg('keywords.Page'), risk: 'none' },
  { keyword: '/Encrypt', description: msg('keywords.Encrypt'), risk: 'low' },
  { keyword: '/ObjStm', description: msg('keywords.ObjStm'), risk: 'low' },
  { keyword: '/JS', description: msg('keywords.JS'), risk: 'high' },
  { keyword: '/JavaScript', description: msg('keywords.JavaScript'), risk: 'high' },
  { keyword: '/AA', description: msg('keywords.AA'), risk: 'medium' },
  { keyword: '/OpenAction', description: msg('keywords.OpenAction'), risk: 'medium' },
  { keyword: '/AcroForm', description: msg('keywords.AcroForm'), risk: 'none' },
  { keyword: '/XFA', description: msg('keywords.XFA'), risk: 'medium' },
  { keyword: '/JBIG2Decode', description: msg('keywords.JBIG2Decode'), risk: 'low' },
  { keyword: '/RichMedia', description: msg('keywords.RichMedia'), risk: 'medium' },
  { keyword: '/Launch', description: msg('keywords.Launch'), risk: 'high' },
  { keyword: '/EmbeddedFile', description: msg('keywords.EmbeddedFile'), risk: 'medium' },
  { keyword: '/URI', description: msg('keywords.URI'), risk: 'low' },
  { keyword: '/SubmitForm', description: msg('keywords.SubmitForm'), risk: 'medium' },
  { keyword: '/GoToR', description: msg('keywords.GoToR'), risk: 'low' },
  { keyword: '/GoToE', description: msg('keywords.GoToE'), risk: 'low' },
  { keyword: '/ImportData', description: msg('keywords.ImportData'), risk: 'medium' },
  { keyword: '/Sig', description: msg('keywords.Sig'), risk: 'none' },
];

type StructureCore = Omit<StructureInfo, 'catalogVersion' | 'effectiveVersion'>;

export function parseStructure(bytes: Uint8Array): StructureCore {
  const head = bytesToLatin1(bytes, 0, Math.min(bytes.length, 4096));
  const headerMatch = /%PDF-(\d+\.\d+)/.exec(head.slice(0, 1024));
  const headerOffset = headerMatch ? headerMatch.index : null;
  const headerVersion = headerMatch ? headerMatch[1] : null;
  const hasBinaryComment = detectBinaryComment(head, headerOffset);
  const linearizationDict = detectLinearization(head);

  const revisionEnds = findRevisionEnds(bytes);
  // En un archivo linealizado el primer %%EOF cierra la sección de la
  // primera página: no es una actualización incremental real.
  if (linearizationDict && revisionEnds.length >= 2) revisionEnds.shift();

  const revisions: RevisionInfo[] = [];
  let objectStreams = 0;
  let xrefStreams = 0;
  let totalObjectDefinitions = 0;
  let start = 0;

  revisionEnds.forEach((end, index) => {
    const text = bytesToLatin1(bytes, start, end);
    const body = scanObjects(text);
    objectStreams += body.objectStreams;
    xrefStreams += body.xrefStreams;
    totalObjectDefinitions += body.objects.length;

    const startxref = findStartxref(text);
    const xref = startxref !== null ? readXref(bytes, startxref) : null;

    revisions.push({
      index,
      startOffset: start,
      endOffset: end,
      byteLength: end - start,
      startxref,
      xrefKind: xref?.kind ?? 'unknown',
      xrefEntries: xref?.entries ?? null,
      trailer: xref?.trailer ?? null,
      definedObjects: body.objects,
      sha256: null,
      signatureIndexes: [],
      // Con cifrado las cadenas del Info están cifradas: no se pueden leer aquí.
      infoDates: xref?.trailer?.info && !xref.trailer.encrypt ? readInfoDates(text, xref.trailer.info) : null,
    });
    start = end;
  });

  const lastEnd = revisionEnds.at(-1) ?? 0;

  return {
    headerVersion,
    headerOffset,
    hasBinaryComment,
    linearized: linearizationDict !== null,
    linearizationDict,
    revisions,
    trailingBytes: revisionEnds.length ? bytes.length - lastEnd : bytes.length,
    totalObjectDefinitions,
    objectStreams,
    xrefStreams,
    keywords: countKeywords(bytes),
  };
}

/**
 * Lee /CreationDate y /ModDate del diccionario Info si la revisión lo define
 * como objeto sin comprimir. Devuelve null si el Info no cambia en ella.
 */
export function readInfoDates(revisionText: string, infoRef: string): RevisionInfo['infoDates'] {
  const [num, gen] = infoRef.split(' ');
  if (!gen) return null;
  const header = new RegExp(`(?:^|[^\\d])${num}\\s+${gen}\\s+obj\\b`, 'g');
  let start = -1;
  // La última definición de la revisión es la que vale.
  for (let m = header.exec(revisionText); m; m = header.exec(revisionText)) start = m.index;
  if (start === -1) return null;
  const end = revisionText.indexOf('endobj', start);
  const body = revisionText.slice(start, end === -1 ? start + 8192 : end);
  const date = (key: string) => {
    const m = new RegExp(`/${key}\\s*\\(((?:\\\\.|[^\\\\)])*)\\)`).exec(body);
    return m ? parsePdfDate(unescapeLiteral(m[1])) : null;
  };
  const dates = { created: date('CreationDate'), modified: date('ModDate') };
  return dates.created || dates.modified ? dates : null;
}

/** Quita los escapes de una cadena literal PDF (ISO 32000-2 §7.3.4.2): \\ddd, \\n, \\(… */
function unescapeLiteral(raw: string): string {
  const named: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
  return raw.replace(/\\([0-7]{1,3}|[\s\S])/g, (_, esc: string) =>
    /^[0-7]/.test(esc) ? String.fromCharCode(parseInt(esc, 8)) : (named[esc] ?? (esc === '\n' || esc === '\r' ? '' : esc)),
  );
}

/** Posiciones (exclusivas) donde termina cada revisión: tras "%%EOF" + EOL. */
export function findRevisionEnds(bytes: Uint8Array): number[] {
  return findAllBytes(bytes, EOF_MARKER).map((pos) => {
    let end = pos + EOF_MARKER.length;
    if (bytes[end] === 0x0d) end++;
    if (bytes[end] === 0x0a) end++;
    return end;
  });
}

function detectBinaryComment(head: string, headerOffset: number | null): boolean {
  if (headerOffset === null) return false;
  const lineEnd = head.slice(headerOffset).search(/[\r\n]/);
  if (lineEnd === -1) return false;
  const rest = head.slice(headerOffset + lineEnd).replace(/^[\r\n]+/, '');
  if (!rest.startsWith('%')) return false;
  const line = rest.slice(1, rest.search(/[\r\n]/) === -1 ? 64 : rest.search(/[\r\n]/));
  let high = 0;
  for (const ch of line) if (ch.charCodeAt(0) > 127) high++;
  return high >= 4;
}

function detectLinearization(head: string): Record<string, string> | null {
  const match = /\d+\s+\d+\s+obj\s*<<([\s\S]*?)>>/.exec(head);
  if (!match || !/\/Linearized/.test(match[1])) return null;
  return parseFlatDict(match[1]);
}

function parseFlatDict(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /\/(\w+)\s*(\[[^\]]*\]|<[^>]*>|\([^)]*\)|\/\w+|[^/\s]+(?:\s+\d+\s+R)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out[m[1]] = m[2].trim().replace(/\s+/g, ' ');
  return out;
}

interface BodyScan {
  objects: string[];
  objectStreams: number;
  xrefStreams: number;
}

/**
 * Recorre las definiciones "n g obj" saltando el contenido de los streams,
 * para no confundir datos binarios con cabeceras de objeto.
 */
export function scanObjects(text: string): BodyScan {
  const objects: string[] = [];
  let objectStreams = 0;
  let xrefStreams = 0;
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    objects.push(`${m[1]} ${m[2]}`);
    const after = m.index + m[0].length;
    const endobj = text.indexOf('endobj', after);
    const stream = text.indexOf('stream', after);
    if (stream !== -1 && (endobj === -1 || stream < endobj)) {
      const dict = text.slice(after, stream);
      if (/\/Type\s*\/ObjStm\b/.test(dict)) objectStreams++;
      if (/\/Type\s*\/XRef\b/.test(dict)) xrefStreams++;
      const endstream = text.indexOf('endstream', stream + 6);
      re.lastIndex = endstream === -1 ? text.length : endstream + 9;
    } else if (endobj !== -1) {
      re.lastIndex = endobj + 6;
    }
  }
  return { objects, objectStreams, xrefStreams };
}

function findStartxref(revisionText: string): number | null {
  const idx = revisionText.lastIndexOf('startxref');
  if (idx === -1) return null;
  const m = /startxref\s+(\d+)/.exec(revisionText.slice(idx, idx + 64));
  return m ? Number(m[1]) : null;
}

interface XrefRead {
  kind: XrefKind;
  entries: number | null;
  trailer: TrailerSummary | null;
}

export function readXref(bytes: Uint8Array, offset: number): XrefRead | null {
  if (offset < 0 || offset >= bytes.length) return null;
  // Algunos generadores desplazan el offset unos bytes: se tolera un margen.
  const windowStart = Math.max(0, offset - 16);
  const probe = bytesToLatin1(bytes, windowStart, Math.min(bytes.length, offset + 64));
  const local = offset - windowStart;
  const tableAt = probe.indexOf('xref', Math.max(0, local - 16));
  const objMatch = /\d+\s+\d+\s+obj/.exec(probe.slice(Math.max(0, local - 16)));

  if (tableAt !== -1 && tableAt - local <= 16 && !probe.slice(Math.max(0, tableAt - 5), tableAt).endsWith('start')) {
    return readXrefTable(bytes, windowStart + tableAt);
  }
  if (objMatch) {
    return readXrefStream(bytes, windowStart + Math.max(0, local - 16) + objMatch.index);
  }
  return { kind: 'unknown', entries: null, trailer: null };
}

function readXrefTable(bytes: Uint8Array, offset: number): XrefRead {
  // Se lee hasta "startxref" (las tablas grandes pueden ocupar varios MB).
  const text = bytesToLatin1(bytes, offset, Math.min(bytes.length, offset + 64 * 1024 * 1024));
  const trailerIdx = text.indexOf('trailer');
  const section = trailerIdx === -1 ? text : text.slice(0, trailerIdx);
  let entries = 0;
  const header = /^[ \t]*(\d+)[ \t]+(\d+)[ \t]*$/gm;
  let m: RegExpExecArray | null;
  while ((m = header.exec(section))) entries += Number(m[2]);

  let trailer: TrailerSummary | null = null;
  if (trailerIdx !== -1) {
    const end = text.indexOf('startxref', trailerIdx);
    trailer = parseTrailer(text.slice(trailerIdx, end === -1 ? trailerIdx + 4096 : end));
  }
  return { kind: 'table', entries, trailer };
}

function readXrefStream(bytes: Uint8Array, offset: number): XrefRead {
  const text = bytesToLatin1(bytes, offset, Math.min(bytes.length, offset + 8192));
  const streamIdx = text.indexOf('stream');
  const dict = streamIdx === -1 ? text : text.slice(0, streamIdx);
  if (!/\/Type\s*\/XRef/.test(dict)) return { kind: 'unknown', entries: null, trailer: null };
  const trailer = parseTrailer(dict);
  let entries: number | null = trailer.size;
  const index = /\/Index\s*\[([^\]]*)\]/.exec(dict);
  if (index) {
    const nums = index[1].trim().split(/\s+/).map(Number);
    entries = 0;
    for (let i = 1; i < nums.length; i += 2) entries += nums[i];
  }
  return { kind: 'stream', entries, trailer };
}

export function parseTrailer(text: string): TrailerSummary {
  const num = (key: string) => {
    const m = new RegExp(`/${key}\\s+(\\d+)(?!\\s+\\d+\\s+R)`).exec(text);
    return m ? Number(m[1]) : null;
  };
  const ref = (key: string) => {
    const m = new RegExp(`/${key}\\s+(\\d+)\\s+(\\d+)\\s+R`).exec(text);
    if (m) return `${m[1]} ${m[2]}`;
    return new RegExp(`/${key}\\s*<<`).test(text) ? 'directo' : null;
  };
  const idMatch = /\/ID\s*\[\s*<([0-9A-Fa-f\s]*)>\s*<([0-9A-Fa-f\s]*)>/.exec(text);
  return {
    size: num('Size'),
    root: ref('Root'),
    info: ref('Info'),
    encrypt: ref('Encrypt'),
    prev: num('Prev'),
    xrefStm: num('XRefStm'),
    id: idMatch
      ? [idMatch[1].replace(/\s/g, '').toLowerCase(), idMatch[2].replace(/\s/g, '').toLowerCase()]
      : null,
  };
}

/** Cuenta nombres PDF normalizando escapes #xx (técnica de ofuscación común). */
export function countKeywords(bytes: Uint8Array): KeywordCount[] {
  const wanted = new Map(AUDIT_KEYWORDS.map((k) => [k.keyword, 0]));
  const chunkSize = 32 * 1024 * 1024;
  const nameRe = /\/[^\s/[\]<>(){}%]+/g;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    // Solapamiento para no partir un nombre entre dos bloques.
    const end = Math.min(bytes.length, offset + chunkSize);
    const text = bytesToLatin1(bytes, offset, Math.min(bytes.length, end + 64));
    let m: RegExpExecArray | null;
    nameRe.lastIndex = 0;
    while ((m = nameRe.exec(text))) {
      if (m.index >= end - offset) break;
      const name = normalizeName(m[0]);
      const current = wanted.get(name);
      if (current !== undefined) wanted.set(name, current + 1);
    }
  }
  return AUDIT_KEYWORDS.map((k) => ({
    keyword: k.keyword,
    raw: wanted.get(k.keyword) ?? 0,
    inObjects: null,
    description: k.description,
    risk: k.risk,
  }));
}

export function normalizeName(name: string): string {
  return name.includes('#')
    ? name.replace(/#([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    : name;
}
