import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';

/**
 * Documento abierto por el visor (una sola entrada). Se conserva al cambiar de
 * sección para no volver a abrirlo y se libera al iniciar otro análisis.
 * No importa pdf.js: lo pueden usar módulos que no cargan el visor.
 */
interface Slot {
  file: File;
  password: string | null;
  promise: Promise<PDFDocumentProxy>;
  destroy: () => Promise<void>;
}

let slot: Slot | null = null;

export function cachedDocument(file: File, password: string | null): Promise<PDFDocumentProxy> | null {
  return slot && slot.file === file && slot.password === password ? slot.promise : null;
}

export function storeDocument(entry: Slot) {
  releaseViewerDocument();
  slot = entry;
}

export function releaseViewerDocument() {
  if (!slot) return;
  void slot.destroy();
  slot = null;
}
