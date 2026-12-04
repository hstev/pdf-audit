import type { AnalysisStep } from '../engine/step';
import { msg, type Message } from '../model/message';
import type { AnnotationInfo } from '../model/report';
import { parsePdfDate } from '../util/pdfDate';

/** Bits del campo /F de las anotaciones (ISO 32000-2 tabla 167). */
const ANNOTATION_FLAGS: [bit: number, label: string][] = [
  [1, 'Invisible'],
  [2, 'Hidden'],
  [4, 'Print'],
  [8, 'NoZoom'],
  [16, 'NoRotate'],
  [32, 'NoView'],
  [64, 'ReadOnly'],
  [128, 'Locked'],
  [256, 'ToggleNoView'],
  [512, 'LockedContents'],
];

interface PdfjsAnnotation {
  id: string;
  subtype: string;
  rect?: number[];
  annotationFlags?: number;
  color?: Uint8ClampedArray | number[] | null;
  contentsObj?: { str?: string };
  titleObj?: { str?: string };
  subject?: string;
  creationDate?: string | null;
  modificationDate?: string | null;
  inReplyTo?: string | null;
  fieldName?: string;
  fieldType?: string;
  hasAppearance?: boolean;
  url?: string;
  unsafeUrl?: string;
  dest?: unknown;
  action?: string;
  actions?: Record<string, string[]>;
  newWindow?: boolean;
  file?: { filename?: string };
}

export const annotationsStep: AnalysisStep = {
  id: 'annotations',
  label: msg('steps.annotations'),
  weight: 8,
  requires: ['pdfjs'],
  async run(ctx, progress) {
    const pdf = ctx.pdfjs!;
    const result: AnnotationInfo[] = [];

    for (let n = 1; n <= pdf.numPages; n++) {
      progress.report(msg('progress.annotationsPage', { page: n, total: pdf.numPages }), (n - 1) / pdf.numPages);
      const page = await pdf.getPage(n);
      const annotations = (await page.getAnnotations({ intent: 'any' }).catch(() => [])) as PdfjsAnnotation[];
      for (const a of annotations) result.push(toInfo(a, n));
      if (n % 10 === 0) await progress.yield();
    }
    ctx.report.annotations = result;
  },
};

function toInfo(a: PdfjsAnnotation, page: number): AnnotationInfo {
  const flags = a.annotationFlags ?? 0;
  return {
    id: a.id,
    page,
    subtype: a.subtype ?? '?',
    rect: a.rect && a.rect.length === 4 ? (a.rect.map((v) => Math.round(v * 100) / 100) as AnnotationInfo['rect']) : null,
    author: a.titleObj?.str || null,
    contents: a.contentsObj?.str || null,
    subject: a.subject || null,
    creationDate: parsePdfDate(a.creationDate) ?? (a.creationDate || null),
    modificationDate: parsePdfDate(a.modificationDate) ?? (a.modificationDate || null),
    color: a.color && a.color.length >= 3 ? rgbToHex(a.color) : null,
    flags: ANNOTATION_FLAGS.filter(([bit]) => flags & bit).map(([, label]) => label),
    actions: describeActions(a),
    uri: a.url ?? a.unsafeUrl ?? null,
    inReplyTo: a.inReplyTo ?? null,
    fieldName: a.fieldName || null,
    fieldType: a.fieldType || null,
    hasAppearance: Boolean(a.hasAppearance),
  };
}

function describeActions(a: PdfjsAnnotation): Message[] {
  const parts: Message[] = [];
  const uri = a.url ?? a.unsafeUrl;
  if (uri) parts.push(msg('annotationAction.uri', { value: uri }));
  if (a.dest) parts.push(msg('annotationAction.destination', { value: typeof a.dest === 'string' ? a.dest : JSON.stringify(a.dest) }));
  if (a.action) parts.push(msg('annotationAction.action', { value: a.action }));
  if (a.file?.filename) parts.push(msg('annotationAction.attachment', { value: a.file.filename }));
  const triggers = Object.keys(a.actions ?? {});
  if (triggers.length) parts.push(msg('annotationAction.javascript', { value: triggers.join(', ') }));
  return parts;
}

function rgbToHex(color: ArrayLike<number>): string {
  return `#${[color[0], color[1], color[2]].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}
