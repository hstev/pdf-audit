import { PDFArray, PDFDict, PDFName, PDFRef, type PDFContext, type PDFObject } from 'pdf-lib';
import type { AnalysisStep } from '../engine/step';
import { msg, raw, type Message } from '../model/message';
import type { FormFieldNode } from '../model/report';
import { asName, asNumber, asText, describe, dictGet, dictGetArray, dictGetDict, refToString } from '../pdf/pdflibUtils';

/** Bits de /Ff (ISO 32000-2 tablas 227, 228, 230, 232). */
const COMMON_FLAGS: [number, string][] = [
  [1, 'ReadOnly'],
  [2, 'Required'],
  [3, 'NoExport'],
];
const TYPE_FLAGS: Record<string, [number, string][]> = {
  Tx: [
    [13, 'Multiline'],
    [14, 'Password'],
    [21, 'FileSelect'],
    [23, 'DoNotSpellCheck'],
    [24, 'DoNotScroll'],
    [25, 'Comb'],
    [26, 'RichText'],
  ],
  Btn: [
    [15, 'NoToggleToOff'],
    [16, 'Radio'],
    [17, 'Pushbutton'],
    [26, 'RadiosInUnison'],
  ],
  Ch: [
    [18, 'Combo'],
    [19, 'Edit'],
    [20, 'Sort'],
    [22, 'MultiSelect'],
    [23, 'DoNotSpellCheck'],
    [27, 'CommitOnSelChange'],
  ],
};

const MAX_DEPTH = 32;

export const formsStep: AnalysisStep = {
  id: 'forms',
  label: msg('steps.forms'),
  weight: 4,
  requires: ['pdflib'],
  async run(ctx, progress) {
    const doc = ctx.pdflib!;
    const context = doc.context;
    const acroForm = dictGetDict(context, doc.catalog, 'AcroForm');

    // Valores ya descifrados por pdf.js (los strings de pdf-lib estarían cifrados).
    progress.report(msg('progress.formValues'), 0.2);
    const pdfjsValues = new Map<string, string>();
    const fieldObjects = ((await ctx.pdfjs?.getFieldObjects().catch(() => null)) ?? {}) as Record<
      string,
      { value?: unknown }[]
    >;
    for (const [name, widgets] of Object.entries(fieldObjects)) {
      const value = widgets.find((w) => w.value !== undefined && w.value !== '')?.value;
      if (value !== undefined) pdfjsValues.set(name, Array.isArray(value) ? value.join(', ') : String(value));
    }

    const pageByRef = new Map<string, number>();
    doc.getPages().forEach((p, i) => pageByRef.set(refToString(p.ref), i + 1));

    const encrypted = Boolean(context.trailerInfo.Encrypt);
    let count = 0;
    let nextId = 0;

    const build = (obj: PDFObject, parentName: string, inherited: { ft: string | null; ff: number }, depth: number): FormFieldNode | null => {
      const dict = obj instanceof PDFRef ? context.lookup(obj) : obj;
      if (!(dict instanceof PDFDict) || depth > MAX_DEPTH) return null;
      const partialName = asText(dictGet(context, dict, 'T')) ?? '';
      const fullName = parentName && partialName ? `${parentName}.${partialName}` : partialName || parentName;
      const ft = asName(dictGet(context, dict, 'FT')) ?? inherited.ft;
      const ff = asNumber(dictGet(context, dict, 'Ff')) ?? inherited.ff;

      const children: FormFieldNode[] = [];
      const widgetPages: number[] = [];
      let widgets = 0;
      const kids = dictGetArray(context, dict, 'Kids');
      for (const kid of kids?.asArray() ?? []) {
        const kidDict = kid instanceof PDFRef ? context.lookup(kid) : kid;
        if (!(kidDict instanceof PDFDict)) continue;
        if (kidDict.has(PDFName.of('T'))) {
          const child = build(kid, fullName, { ft, ff }, depth + 1);
          if (child) children.push(child);
        } else {
          widgets++;
          const page = widgetPage(kidDict, pageByRef);
          if (page) widgetPages.push(page);
        }
      }
      // Un campo sin hijos es a la vez su propio widget.
      if (!kids && dict.has(PDFName.of('Subtype'))) {
        widgets = 1;
        const page = widgetPage(dict, pageByRef);
        if (page) widgetPages.push(page);
      }

      count++;
      return {
        id: `f${nextId++}`,
        partialName,
        fullName,
        type: describeType(ft, ff),
        value: pdfjsValues.get(fullName) ?? (encrypted ? null : valueText(context, dict.get(PDFName.of('V')))),
        defaultValue: encrypted ? null : valueText(context, dict.get(PDFName.of('DV'))),
        flags: decodeFlags(ft, ff),
        objectRef: obj instanceof PDFRef ? refToString(obj) : null,
        widgets,
        pages: [...new Set(widgetPages)].sort((a, b) => a - b),
        hasActions: dict.has(PDFName.of('AA')) || dict.has(PDFName.of('A')),
        children,
      };
    };

    const fields: FormFieldNode[] = [];
    const roots = dictGetArray(context, acroForm, 'Fields');
    const total = roots?.size() ?? 0;
    for (const [i, field] of (roots?.asArray() ?? []).entries()) {
      const node = build(field, '', { ft: null, ff: 0 }, 0);
      if (node) fields.push(node);
      if (i % 50 === 0) {
        progress.report(msg('progress.formFields', { done: i + 1, total }), 0.3 + (0.7 * i) / Math.max(1, total));
        await progress.yield();
      }
    }

    const hasXfa = Boolean(acroForm?.has(PDFName.of('XFA')));
    const sigFlags = asNumber(dictGet(context, acroForm, 'SigFlags')) ?? 0;
    const calculationOrder = (dictGetArray(context, acroForm, 'CO')?.asArray() ?? []).map((r) => describe(context, r));

    ctx.report.forms = {
      type: !acroForm ? 'none' : hasXfa ? (fields.length ? 'hybrid' : 'xfa') : 'acroform',
      needAppearances: dictGet(context, acroForm, 'NeedAppearances')?.toString() === 'true',
      signatureFlags: [
        ...(sigFlags & 1 ? ['SignaturesExist'] : []),
        ...(sigFlags & 2 ? ['AppendOnly'] : []),
      ],
      fieldCount: count,
      fields,
      calculationOrder,
    };
  },
};

function widgetPage(widget: PDFDict, pageByRef: Map<string, number>): number | null {
  const p = widget.get(PDFName.of('P'));
  return p instanceof PDFRef ? (pageByRef.get(refToString(p)) ?? null) : null;
}

function describeType(ft: string | null, ff: number): Message | null {
  switch (ft) {
    case 'Tx':
      return msg('fieldTypes.text');
    case 'Btn':
      if (ff & (1 << 16)) return msg('fieldTypes.pushbutton');
      if (ff & (1 << 15)) return msg('fieldTypes.radio');
      return msg('fieldTypes.checkbox');
    case 'Ch':
      return msg(ff & (1 << 17) ? 'fieldTypes.combo' : 'fieldTypes.list');
    case 'Sig':
      return msg('fieldTypes.signature');
    default:
      return ft ? raw(ft) : null;
  }
}

function decodeFlags(ft: string | null, ff: number): string[] {
  const table = [...COMMON_FLAGS, ...(ft ? (TYPE_FLAGS[ft] ?? []) : [])];
  return table.filter(([bit]) => ff & (1 << (bit - 1))).map(([, label]) => label);
}

function valueText(context: PDFContext, value: PDFObject | undefined): string | null {
  if (!value) return null;
  const target = value instanceof PDFRef ? context.lookup(value) : value;
  if (target instanceof PDFDict) {
    // Un diccionario (p. ej. la firma de un campo /Sig) se resume sin volcar su contenido.
    const type = asName(target.get(PDFName.of('Type')));
    return type ? `<< /Type /${type} … >>` : '<< … >>';
  }
  if (target instanceof PDFArray) return target.asArray().map((v) => asText(v) ?? describe(context, v)).join(', ');
  return asText(target) ?? describe(context, target);
}
