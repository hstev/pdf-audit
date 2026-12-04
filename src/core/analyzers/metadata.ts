import { PDFDict, PDFName } from 'pdf-lib';
import type { AnalysisStep } from '../engine/step';
import { msg, type Message } from '../model/message';
import type { XmpProperty } from '../model/report';
import type { AnalysisContext } from '../engine/context';
import { asName, asText, dictGet, dictGetDict } from '../pdf/pdflibUtils';
import { parsePdfDate } from '../util/pdfDate';

/** Prefijos XMP habituales y su espacio de nombres. */
const XMP_NAMESPACES: Record<string, string> = {
  dc: 'http://purl.org/dc/elements/1.1/',
  xmp: 'http://ns.adobe.com/xap/1.0/',
  xmpMM: 'http://ns.adobe.com/xap/1.0/mm/',
  xmpRights: 'http://ns.adobe.com/xap/1.0/rights/',
  pdf: 'http://ns.adobe.com/pdf/1.3/',
  pdfaid: 'http://www.aiim.org/pdfa/ns/id/',
  pdfuaid: 'http://www.aiim.org/pdfua/ns/id/',
  pdfx: 'http://ns.adobe.com/pdfx/1.3/',
  photoshop: 'http://ns.adobe.com/photoshop/1.0/',
  stEvt: 'http://ns.adobe.com/xap/1.0/sType/ResourceEvent#',
  stRef: 'http://ns.adobe.com/xap/1.0/sType/ResourceRef#',
};

const DATE_KEYS = new Set(['CreationDate', 'ModDate']);
/** Claves internas de pdf.js que no forman parte del diccionario Info. */
const PDFJS_INTERNAL = /^(PDFFormatVersion|Is[A-Z]\w+|Language|EncryptFilterName|Custom)$/;

interface PdfjsInfo {
  [key: string]: unknown;
  Custom?: Map<string, unknown> | Record<string, unknown>;
  Language?: string | null;
}

export const metadataStep: AnalysisStep = {
  id: 'metadata',
  label: msg('steps.metadata'),
  weight: 4,
  requires: ['pdfjs'],
  async run(ctx, progress) {
    const pdf = ctx.pdfjs!;
    progress.report(msg('progress.metadataInfo'), 0.2);
    const { info: rawInfo, metadata } = await pdf.getMetadata();
    const info = rawInfo as PdfjsInfo;

    const flat: Record<string, string> = {};
    for (const [key, value] of Object.entries(info)) {
      if (PDFJS_INTERNAL.test(key) || value === null || value === undefined) continue;
      flat[key] = stringify(value);
    }
    // pdf.js entrega las claves personalizadas como Map (v6) u objeto (versiones previas).
    const custom = info.Custom instanceof Map ? [...info.Custom] : Object.entries(info.Custom ?? {});
    for (const [key, value] of custom) flat[String(key)] = stringify(value);

    const infoDates = Object.entries(flat)
      .filter(([key]) => DATE_KEYS.has(key))
      .map(([key, raw]) => ({ key, raw, iso: parsePdfDate(raw) }));

    progress.report(msg('progress.metadataXmp'), 0.6);
    const properties: XmpProperty[] = [];
    let raw: string | null = null;
    if (metadata) {
      raw = metadata.getRaw();
      for (const [fullName, value] of metadata as unknown as Iterable<[string, unknown]>) {
        const [prefix, name] = fullName.includes(':') ? fullName.split(':', 2) : ['', fullName];
        properties.push({
          prefix,
          name,
          namespace: XMP_NAMESPACES[prefix] ?? '',
          value: stringify(value),
        });
      }
    }

    const xmpValue = (key: string) => properties.find((p) => `${p.prefix}:${p.name}` === key)?.value;
    const pdfaPart = xmpValue('pdfaid:part');
    const pdfaConformance = xmpValue('pdfaid:conformance');

    ctx.report.metadata = {
      info: flat,
      infoDates,
      xmp: { raw, properties },
      language: info.Language ?? catalogLanguage(ctx),
      pdfaConformance: pdfaPart ? `PDF/A-${pdfaPart}${(pdfaConformance ?? '').toLowerCase()}` : null,
      pdfuaPart: xmpValue('pdfuaid:part') ?? null,
      fingerprints: pdf.fingerprints.filter((f): f is string => Boolean(f)),
    };

    // Información general del documento (catálogo).
    progress.report(msg('progress.metadataCatalog'), 0.85);
    const [markInfo, layout, mode, prefs, openAction] = await Promise.all([
      pdf.getMarkInfo().catch(() => null),
      pdf.getPageLayout().catch(() => null),
      pdf.getPageMode().catch(() => null),
      pdf.getViewerPreferences().catch(() => null),
      pdf.getOpenAction().catch(() => null),
    ]);
    const catalog = ctx.pdflib?.catalog;
    ctx.report.document = {
      pageCount: pdf.numPages,
      pageLayout: layout || null,
      pageMode: mode || null,
      isTagged: Boolean(markInfo?.Marked),
      hasStructTree: Boolean(catalog?.has(PDFName.of('StructTreeRoot'))),
      isAcroFormPresent: Boolean(info.IsAcroFormPresent),
      isXfaPresent: Boolean(info.IsXFAPresent),
      isCollection: Boolean(info.IsCollectionPresent),
      openAction: describeOpenAction(openAction, ctx),
      viewerPreferences: Object.fromEntries([...(prefs ?? new Map())].map(([k, v]) => [String(k), stringify(v)])),
    };
  },
};

function catalogLanguage(ctx: AnalysisContext): string | null {
  const catalog = ctx.pdflib?.catalog;
  if (!catalog) return null;
  return asText(dictGet(ctx.pdflib!.context, catalog, 'Lang'));
}

function describeOpenAction(openAction: Map<string, unknown> | null, ctx: AnalysisContext): Message | null {
  const named = openAction?.get('action');
  const dest = openAction?.get('dest');
  if (named) return msg('openAction.named', { name: stringify(named) });
  if (dest) return msg('openAction.destination', { dest: stringify(dest) });
  // pdf.js no expone las acciones JavaScript o de otro tipo: se consulta el catálogo.
  const doc = ctx.pdflib;
  if (!doc) return null;
  const action = dictGetDict(doc.context, doc.catalog, 'OpenAction');
  if (action instanceof PDFDict) {
    const type = asName(action.get(PDFName.of('S')));
    return type ? msg('openAction.typed', { type }) : msg('openAction.generic');
  }
  return null;
}

export function stringify(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(stringify).join(', ');
  if (typeof value === 'object' && 'name' in value) return `/${String((value as { name: unknown }).name)}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
