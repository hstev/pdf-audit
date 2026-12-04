import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFStream,
  ParseSpeeds,
  type PDFObject,
} from 'pdf-lib';
import type { AnalysisStep } from '../engine/step';
import { msg } from '../model/message';
import type { PdfObjectEntry } from '../model/pdfValue';
import { asName, classify, refToString, serialize } from '../pdf/pdflibUtils';

/** Límite de objetos serializados para la vista de árbol. */
const MAX_OBJECTS = 250_000;

export const objectsStep: AnalysisStep = {
  id: 'objects',
  label: msg('steps.objects'),
  weight: 14,
  async run(ctx, progress) {
    progress.report(msg('progress.objectsParse'), null);
    await progress.yield();

    const doc = await PDFDocument.load(ctx.bytes, {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      updateMetadata: false,
      parseSpeed: ParseSpeeds.Fast,
    });
    ctx.pdflib = doc;

    const indirect = doc.context.enumerateIndirectObjects();
    const objects: Record<string, PdfObjectEntry> = {};
    const nameCounts = new Map<string, number>();

    for (const [i, [ref, obj]] of indirect.entries()) {
      if (i >= MAX_OBJECTS) break;
      const key = refToString(ref);
      objects[key] = { ref: key, kind: classify(obj), value: serialize(obj) };
      countNames(obj, nameCounts);
      if (i % 2000 === 0) {
        progress.report(msg('progress.objectsSerialize', { done: i, total: indirect.length }), i / indirect.length);
        await progress.yield();
      }
    }

    const trailer = doc.context.trailerInfo;
    const trailerDict = doc.context.obj({});
    if (trailer.Root) trailerDict.set(PDFName.of('Root'), trailer.Root);
    if (trailer.Info) trailerDict.set(PDFName.of('Info'), trailer.Info);
    if (trailer.Encrypt) trailerDict.set(PDFName.of('Encrypt'), trailer.Encrypt);
    if (trailer.ID) trailerDict.set(PDFName.of('ID'), trailer.ID);

    ctx.report.objects = {
      trailer: serialize(trailerDict),
      objects,
      count: indirect.length,
      truncated: indirect.length > MAX_OBJECTS,
    };

    const structure = ctx.report.structure;
    if (structure) {
      for (const k of structure.keywords) k.inObjects = nameCounts.get(k.keyword) ?? 0;
      const catalogVersion = asName(doc.catalog.get(PDFName.of('Version')));
      structure.catalogVersion = catalogVersion;
      structure.effectiveVersion = maxVersion(structure.headerVersion, catalogVersion);
    }
  },
};

function countNames(obj: PDFObject, counts: Map<string, number>): void {
  const bump = (name: string) => counts.set(`/${name}`, (counts.get(`/${name}`) ?? 0) + 1);
  const stack: PDFObject[] = [obj];
  while (stack.length) {
    const current = stack.pop()!;
    if (current instanceof PDFName) bump(current.decodeText());
    else if (current instanceof PDFArray) stack.push(...current.asArray());
    else if (current instanceof PDFDict || current instanceof PDFStream) {
      const dict = current instanceof PDFStream ? current.dict : current;
      for (const [k, v] of dict.entries()) {
        bump(k.decodeText());
        stack.push(v);
      }
    }
  }
}

function maxVersion(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return Number.parseFloat(b) > Number.parseFloat(a) ? b : a;
}
