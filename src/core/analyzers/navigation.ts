import type { AnalysisStep } from '../engine/step';
import { msg } from '../model/message';
import type { AttachmentInfo, LayerInfo, OutlineNode } from '../model/report';
import { sha256 } from './hashes';

interface PdfjsOutlineItem {
  title: string;
  bold: boolean;
  italic: boolean;
  dest: string | unknown[] | null;
  url: string | null;
  unsafeUrl?: string;
  items: PdfjsOutlineItem[];
}

const MAX_OUTLINE_DEPTH = 64;

export const navigationStep: AnalysisStep = {
  id: 'navigation',
  label: msg('steps.navigation'),
  weight: 4,
  requires: ['pdfjs'],
  async run(ctx, progress) {
    const pdf = ctx.pdfjs!;

    progress.report(msg('progress.outline'), 0.1);
    const outline = ((await pdf.getOutline().catch(() => null)) ?? []) as PdfjsOutlineItem[];
    let nextId = 0;
    const toNode = (item: PdfjsOutlineItem, depth: number): OutlineNode => ({
      id: `o${nextId++}`,
      title: item.title ?? '',
      destination: item.dest ? (typeof item.dest === 'string' ? item.dest : describeDest(item.dest)) : null,
      url: item.url ?? item.unsafeUrl ?? null,
      bold: item.bold,
      italic: item.italic,
      children: depth < MAX_OUTLINE_DEPTH ? (item.items ?? []).map((child) => toNode(child, depth + 1)) : [],
    });

    progress.report(msg('progress.attachments'), 0.35);
    const attachments: AttachmentInfo[] = [];
    const catalogAttachments = await pdf.getAttachments().catch(() => null);
    for (const [id, attachment] of catalogAttachments ?? []) {
      const content = attachment.content ?? (await pdf.getAttachmentContent(id).catch(() => null));
      attachments.push({
        filename: attachment.filename || attachment.rawFilename || id,
        description: attachment.description || null,
        size: content?.length ?? 0,
        mimeType: guessMime(attachment.filename),
        sha256: content ? await sha256(content) : null,
        source: 'document',
        page: null,
      });
    }

    progress.report(msg('progress.layers'), 0.7);
    const layers: LayerInfo[] = [];
    const ocConfig = await pdf.getOptionalContentConfig({ intent: 'any' }).catch(() => null);
    if (ocConfig) {
      for (const [id, group] of ocConfig as unknown as Iterable<[string, { name: string | null; intent: string | null; visible: boolean }]>) {
        layers.push({ id, name: group.name ?? '', visible: group.visible, intent: group.intent ?? null });
      }
    }

    progress.report(msg('progress.destinations'), 0.9);
    const destinations = await pdf.getDestinations().catch(() => null);
    const pageLabels = await pdf.getPageLabels().catch(() => null);

    ctx.report.navigation = {
      outline: outline.map((item) => toNode(item, 0)),
      attachments,
      layers,
      pageLabels,
      namedDestinations: countEntries(destinations),
    };
  },
};

function describeDest(dest: unknown[]): string {
  const [target, type, ...args] = dest;
  const page =
    target && typeof target === 'object' && 'num' in target ? `obj ${(target as { num: number }).num}` : String(target);
  const kind = type && typeof type === 'object' && 'name' in type ? (type as { name: string }).name : String(type ?? '');
  return `${page} /${kind} ${args.filter((a) => a !== null).join(' ')}`.trim();
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  xml: 'application/xml',
  json: 'application/json',
  txt: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  exe: 'application/x-msdownload',
  js: 'text/javascript',
  html: 'text/html',
};

function guessMime(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase();
  return ext ? (MIME_BY_EXTENSION[ext] ?? null) : null;
}

function countEntries(value: unknown): number {
  if (value instanceof Map) return value.size;
  return value && typeof value === 'object' ? Object.keys(value).length : 0;
}
