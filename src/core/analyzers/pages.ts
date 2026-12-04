import { PDFArray, PDFName, type PDFDocument, type PDFPage } from 'pdf-lib';
import type { AnalysisStep } from '../engine/step';
import { msg } from '../model/message';
import type { BoxName, PageBox, PageInfo } from '../model/report';
import { asNumber, resolve } from '../pdf/pdflibUtils';
import { ResourceRegistry } from '../pdf/resourceWalker';

const OPTIONAL_BOXES: BoxName[] = ['CropBox', 'BleedBox', 'TrimBox', 'ArtBox'];

export const pagesStep: AnalysisStep = {
  id: 'pages',
  label: msg('steps.pages'),
  weight: 16,
  requires: ['pdfjs'],
  async run(ctx, progress) {
    const pdf = ctx.pdfjs!;
    const libPages = safePages(ctx.pdflib);
    const registry = ctx.pdflib ? new ResourceRegistry(ctx.pdflib.context) : null;
    const labels = await pdf.getPageLabels().catch(() => null);
    const pages: PageInfo[] = [];

    for (let n = 1; n <= pdf.numPages; n++) {
      progress.report(msg('progress.page', { page: n, total: pdf.numPages }), (n - 1) / pdf.numPages);
      const page = await pdf.getPage(n);
      const text = await page.getTextContent().catch(() => null);
      const textCharacters = text
        ? text.items.reduce((sum, item) => sum + ('str' in item ? item.str.replace(/\s/g, '').length : 0), 0)
        : 0;

      const libPage = libPages?.[n - 1];
      const counts = registry && libPage ? registry.collect(libPage.node.Resources(), n) : { fonts: 0, images: 0 };
      const [x0, y0, x1, y1] = page.view;

      pages.push({
        number: n,
        label: labels?.[n - 1] ?? null,
        objectRef: page.ref ? `${page.ref.num} ${page.ref.gen}` : null,
        width: round(x1 - x0),
        height: round(y1 - y0),
        rotation: page.rotate,
        userUnit: page.userUnit,
        boxes: libPage ? readBoxes(libPage) : [],
        annotationCount: libPage?.node.Annots()?.size() ?? 0,
        textCharacters,
        fontCount: counts.fonts,
        imageCount: counts.images,
        hasTransparencyGroup: Boolean(libPage?.node.has(PDFName.of('Group'))),
        likelyScanned: counts.images > 0 && textCharacters < 20,
      });

      page.cleanup();
      if (n % 5 === 0) await progress.yield();
    }

    ctx.report.pages = pages;
    if (registry) {
      ctx.report.resources = {
        fonts: [...registry.fonts.values()],
        images: [...registry.images.values()],
      };
    }
  },
};

function safePages(doc: PDFDocument | null): PDFPage[] | null {
  try {
    return doc ? doc.getPages() : null;
  } catch {
    return null;
  }
}

function readBoxes(page: PDFPage): PageBox[] {
  const toBox = (name: BoxName, box: { x: number; y: number; width: number; height: number }): PageBox => ({
    name,
    x: round(box.x),
    y: round(box.y),
    width: round(box.width),
    height: round(box.height),
  });
  const boxes: PageBox[] = [toBox('MediaBox', page.getMediaBox())];
  for (const name of OPTIONAL_BOXES) {
    // Solo se informan las cajas declaradas (directamente o por herencia).
    const declared = resolve(page.doc.context, page.node.getInheritableAttribute(PDFName.of(name)));
    if (!(declared instanceof PDFArray) || declared.size() !== 4) continue;
    const [a, b, c, d] = declared.asArray().map((v) => asNumber(resolve(page.doc.context, v)) ?? 0);
    boxes.push(toBox(name, { x: Math.min(a, c), y: Math.min(b, d), width: Math.abs(c - a), height: Math.abs(d - b) }));
  }
  return boxes;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
