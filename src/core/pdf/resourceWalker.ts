/**
 * Recorre los diccionarios de recursos (§7.8.3) de cada página para
 * inventariar fuentes (§9) e imágenes (§8.9), incluyendo las que están
 * dentro de XObjects de formulario anidados.
 */

import { PDFDict, PDFName, PDFRef, PDFStream, type PDFContext, type PDFObject } from 'pdf-lib';
import type { FontInfo, ImageInfo } from '../model/report';
import {
  asName,
  asNumber,
  dictGet,
  dictGetArray,
  dictGetDict,
  nameOrFirst,
  namesOf,
  refToString,
} from './pdflibUtils';

export class ResourceRegistry {
  readonly fonts = new Map<string, FontInfo>();
  readonly images = new Map<string, ImageInfo>();

  private readonly context: PDFContext;

  constructor(context: PDFContext) {
    this.context = context;
  }

  /** Registra los recursos de una página y devuelve cuántos usa. */
  collect(resources: PDFDict | undefined, page: number): { fonts: number; images: number } {
    const fonts = new Set<string>();
    const images = new Set<string>();
    this.walk(resources, page, fonts, images, new Set());
    return { fonts: fonts.size, images: images.size };
  }

  private walk(
    resources: PDFDict | undefined,
    page: number,
    fonts: Set<string>,
    images: Set<string>,
    visited: Set<string>,
  ): void {
    if (!resources) return;
    const ctx = this.context;

    const fontDict = dictGetDict(ctx, resources, 'Font');
    for (const [name, value] of fontDict?.entries() ?? []) {
      const key = keyFor(value, `font:${page}:${name.decodeText()}`);
      const font = resolveDict(ctx, value);
      if (!font) continue;
      fonts.add(key);
      const existing = this.fonts.get(key);
      if (existing) addPage(existing.pages, page);
      else this.fonts.set(key, describeFont(ctx, key, font, page));
    }

    const xobjects = dictGetDict(ctx, resources, 'XObject');
    for (const [name, value] of xobjects?.entries() ?? []) {
      const key = keyFor(value, `xobj:${page}:${name.decodeText()}`);
      const target = value instanceof PDFRef ? ctx.lookup(value) : value;
      if (!(target instanceof PDFStream)) continue;
      const subtype = asName(target.dict.get(PDFName.of('Subtype')));
      if (subtype === 'Image') {
        images.add(key);
        const existing = this.images.get(key);
        if (existing) addPage(existing.pages, page);
        else this.images.set(key, describeImage(ctx, key, target, page));
      } else if (subtype === 'Form' && !visited.has(key)) {
        visited.add(key);
        this.walk(dictGetDict(ctx, target.dict, 'Resources'), page, fonts, images, visited);
      }
    }
  }
}

function keyFor(value: PDFObject, fallback: string): string {
  return value instanceof PDFRef ? refToString(value) : fallback;
}

function resolveDict(ctx: PDFContext, value: PDFObject): PDFDict | undefined {
  const target = value instanceof PDFRef ? ctx.lookup(value) : value;
  return target instanceof PDFDict ? target : undefined;
}

function addPage(pages: number[], page: number) {
  if (pages.at(-1) !== page && !pages.includes(page)) pages.push(page);
}

const FONT_FILE_FORMATS: Record<string, string> = {
  FontFile: 'Type 1',
  FontFile2: 'TrueType',
};

function describeFont(ctx: PDFContext, key: string, font: PDFDict, page: number): FontInfo {
  const subtype = asName(font.get(PDFName.of('Subtype'))) ?? '?';
  const baseFont = asName(dictGet(ctx, font, 'BaseFont')) ?? '';

  // Las fuentes compuestas (Type0) guardan el descriptor en la fuente descendiente.
  let descriptorOwner: PDFDict | undefined = font;
  if (subtype === 'Type0') {
    const descendants = dictGetArray(ctx, font, 'DescendantFonts');
    const first = descendants && descendants.size() > 0 ? descendants.get(0) : undefined;
    descriptorOwner = first ? resolveDict(ctx, first) : undefined;
  }
  const descriptor = dictGetDict(ctx, descriptorOwner, 'FontDescriptor');

  let embeddedFormat: string | null = null;
  for (const fileKey of ['FontFile', 'FontFile2', 'FontFile3']) {
    const file = dictGet(ctx, descriptor, fileKey);
    if (file instanceof PDFStream) {
      embeddedFormat =
        FONT_FILE_FORMATS[fileKey] ?? asName(file.dict.get(PDFName.of('Subtype'))) ?? 'Compact Font Format';
      break;
    }
  }

  return {
    objectRef: key.includes(':') ? '' : key,
    baseFont,
    subtype: subtype === 'Type0' ? `Type0 (${asName(dictGet(ctx, descriptorOwner, 'Subtype')) ?? 'CID'})` : subtype,
    encoding: nameOrFirst(ctx, font.get(PDFName.of('Encoding'))) ?? (font.has(PDFName.of('Encoding')) ? '<< /Differences … >>' : null),
    embedded: embeddedFormat !== null || subtype === 'Type3',
    embeddedFormat: subtype === 'Type3' ? 'Type 3' : embeddedFormat,
    subset: /^[A-Z]{6}\+/.test(baseFont),
    toUnicode: font.has(PDFName.of('ToUnicode')),
    pages: [page],
  };
}

function describeImage(ctx: PDFContext, key: string, image: PDFStream, page: number): ImageInfo {
  const dict = image.dict;
  return {
    objectRef: key.includes(':') ? '' : key,
    width: asNumber(dictGet(ctx, dict, 'Width')) ?? 0,
    height: asNumber(dictGet(ctx, dict, 'Height')) ?? 0,
    bitsPerComponent: asNumber(dictGet(ctx, dict, 'BitsPerComponent')),
    colorSpace: nameOrFirst(ctx, dict.get(PDFName.of('ColorSpace'))),
    filters: namesOf(ctx, dict.get(PDFName.of('Filter'))),
    encodedLength: image.getContentsSize(),
    isMask: dictGet(ctx, dict, 'ImageMask')?.toString() === 'true',
    pages: [page],
  };
}
