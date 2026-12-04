/**
 * Utilidades sobre los objetos de pdf-lib: resolución de referencias,
 * conversión a tipos JS y serialización al modelo `PdfValue`.
 */

import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib';
import type { PdfDictEntry, PdfValue } from '../model/pdfValue';

export const MAX_STRING_PREVIEW = 400;
const MAX_ARRAY_ITEMS = 2000;

export function refToString(ref: PDFRef): string {
  return `${ref.objectNumber} ${ref.generationNumber}`;
}

export function resolve(context: PDFContext, obj: PDFObject | undefined): PDFObject | undefined {
  if (obj instanceof PDFRef) return context.lookup(obj);
  return obj;
}

export function dictGet(context: PDFContext, dict: PDFDict | undefined, key: string): PDFObject | undefined {
  if (!dict) return undefined;
  return resolve(context, dict.get(PDFName.of(key)));
}

export function dictGetDict(context: PDFContext, dict: PDFDict | undefined, key: string): PDFDict | undefined {
  const value = dictGet(context, dict, key);
  if (value instanceof PDFDict) return value;
  if (value instanceof PDFStream) return value.dict;
  return undefined;
}

export function dictGetArray(context: PDFContext, dict: PDFDict | undefined, key: string): PDFArray | undefined {
  const value = dictGet(context, dict, key);
  return value instanceof PDFArray ? value : undefined;
}

export function asName(obj: PDFObject | undefined): string | null {
  return obj instanceof PDFName ? obj.decodeText() : null;
}

export function asNumber(obj: PDFObject | undefined): number | null {
  return obj instanceof PDFNumber ? obj.asNumber() : null;
}

export function asText(obj: PDFObject | undefined): string | null {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    try {
      return obj.decodeText();
    } catch {
      return obj.asString();
    }
  }
  if (obj instanceof PDFName) return obj.decodeText();
  return null;
}

/** Bytes crudos de un string PDF (útil para /Contents de firmas). */
export function asBytes(obj: PDFObject | undefined): Uint8Array | null {
  if (obj instanceof PDFHexString || obj instanceof PDFString) return obj.asBytes();
  return null;
}

export function nameOrFirst(context: PDFContext, obj: PDFObject | undefined): string | null {
  const value = resolve(context, obj);
  if (value instanceof PDFName) return value.decodeText();
  if (value instanceof PDFArray && value.size() > 0) {
    return asName(resolve(context, value.get(0))) ?? null;
  }
  return null;
}

export function namesOf(context: PDFContext, obj: PDFObject | undefined): string[] {
  const value = resolve(context, obj);
  if (value instanceof PDFName) return [value.decodeText()];
  if (value instanceof PDFArray) {
    return value
      .asArray()
      .map((item) => asName(resolve(context, item)))
      .filter((n): n is string => n !== null);
  }
  return [];
}

/** Texto compacto de un objeto para mostrar en una sola línea. */
export function describe(context: PDFContext, obj: PDFObject | undefined, depth = 0): string {
  if (obj === undefined) return '';
  if (obj instanceof PDFRef) return `${refToString(obj)} R`;
  if (obj instanceof PDFName) return `/${obj.decodeText()}`;
  if (obj instanceof PDFNumber) return String(obj.asNumber());
  if (obj instanceof PDFString || obj instanceof PDFHexString) return asText(obj) ?? '';
  if (obj instanceof PDFBool) return String(obj.asBoolean());
  if (obj === PDFNull) return 'null';
  if (obj instanceof PDFArray) {
    if (depth > 1) return `[… ${obj.size()}]`;
    return `[${obj.asArray().map((o) => describe(context, o, depth + 1)).join(' ')}]`;
  }
  if (obj instanceof PDFDict) {
    if (depth > 1) return '<<…>>';
    const parts = obj.entries().map(([k, v]) => `/${k.decodeText()} ${describe(context, v, depth + 1)}`);
    return `<< ${parts.join(' ')} >>`;
  }
  if (obj instanceof PDFStream) return `stream ${describe(context, obj.dict, depth)}`;
  return obj.toString();
}

/** Convierte un objeto pdf-lib al modelo serializable (sin seguir referencias). */
export function serialize(obj: PDFObject | undefined): PdfValue {
  if (obj === undefined || obj === PDFNull) return { t: 'null' };
  if (obj instanceof PDFRef) return { t: 'ref', ref: refToString(obj) };
  if (obj instanceof PDFName) return { t: 'name', v: obj.decodeText() };
  if (obj instanceof PDFNumber) return { t: 'num', v: obj.asNumber() };
  if (obj instanceof PDFBool) return { t: 'bool', v: obj.asBoolean() };
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const text = asText(obj) ?? '';
    return {
      t: 'str',
      v: text.length > MAX_STRING_PREVIEW ? text.slice(0, MAX_STRING_PREVIEW) : text,
      hex: obj instanceof PDFHexString,
      truncated: text.length > MAX_STRING_PREVIEW,
    };
  }
  if (obj instanceof PDFArray) {
    const items = obj.asArray().slice(0, MAX_ARRAY_ITEMS).map(serialize);
    if (obj.size() > MAX_ARRAY_ITEMS) {
      items.push({ t: 'more', count: obj.size() - MAX_ARRAY_ITEMS });
    }
    return { t: 'array', items };
  }
  if (obj instanceof PDFDict) return { t: 'dict', entries: serializeEntries(obj) };
  if (obj instanceof PDFStream) {
    return { t: 'stream', entries: serializeEntries(obj.dict), encodedLength: obj.getContentsSize() };
  }
  return { t: 'unknown', v: obj.toString().slice(0, MAX_STRING_PREVIEW) };
}

function serializeEntries(dict: PDFDict): PdfDictEntry[] {
  return dict.entries().map(([key, value]) => [key.decodeText(), serialize(value)]);
}

/** Clasificación legible de un objeto: /Type, /Subtype o el tipo sintáctico. */
export function classify(obj: PDFObject): string {
  const dict = obj instanceof PDFStream ? obj.dict : obj instanceof PDFDict ? obj : null;
  if (dict) {
    const type = asName(dict.get(PDFName.of('Type')));
    const subtype = asName(dict.get(PDFName.of('Subtype')));
    if (type && subtype) return `${type}/${subtype}`;
    if (type) return type;
    if (subtype) return subtype;
    if (dict.has(PDFName.of('FT'))) return 'Field';
    if (dict.has(PDFName.of('S')) && asName(dict.get(PDFName.of('S')))) return 'Action';
    return obj instanceof PDFStream ? 'Stream' : 'Dictionary';
  }
  if (obj instanceof PDFArray) return 'Array';
  if (obj instanceof PDFString || obj instanceof PDFHexString) return 'String';
  if (obj instanceof PDFNumber) return 'Number';
  if (obj instanceof PDFName) return 'Name';
  return 'Object';
}

/**
 * Recorre en profundidad todos los objetos alcanzables desde `root`,
 * resolviendo referencias una sola vez (evita ciclos).
 */
export function walk(
  context: PDFContext,
  root: PDFObject,
  visit: (obj: PDFObject, ownerRef: string | null, key: string | null) => void,
): void {
  const seen = new Set<string>();
  const stack: { obj: PDFObject; owner: string | null; key: string | null }[] = [
    { obj: root, owner: null, key: null },
  ];
  while (stack.length) {
    const { obj, owner, key } = stack.pop()!;
    if (obj instanceof PDFRef) {
      const id = refToString(obj);
      if (seen.has(id)) continue;
      seen.add(id);
      const target = context.lookup(obj);
      if (target) stack.push({ obj: target, owner: id, key });
      continue;
    }
    visit(obj, owner, key);
    if (obj instanceof PDFArray) {
      for (const item of obj.asArray()) stack.push({ obj: item, owner, key });
    } else if (obj instanceof PDFDict || obj instanceof PDFStream) {
      const dict = obj instanceof PDFStream ? obj.dict : obj;
      for (const [k, v] of dict.entries()) {
        // /Parent apunta hacia arriba en el árbol: seguirlo duplica trabajo.
        if (k.decodeText() === 'Parent') continue;
        stack.push({ obj: v, owner, key: k.decodeText() });
      }
    }
  }
}
