import type { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { AnalysisReport } from '../model/report';

/** Pide una contraseña al usuario. Devuelve null si cancela. */
export type PasswordRequester = (retry: boolean) => Promise<string | null>;

/**
 * Estado compartido entre los pasos del análisis.
 * Cada paso lee lo que necesita y escribe su sección en `report`.
 */
export interface AnalysisContext {
  readonly bytes: Uint8Array;
  readonly report: AnalysisReport;
  readonly requestPassword: PasswordRequester;
  /** Documento interpretado por pdf.js (descifra y resuelve el documento final). */
  pdfjs: PDFDocumentProxy | null;
  /** Documento interpretado por pdf-lib (acceso a los objetos de bajo nivel). */
  pdflib: PDFDocument | null;
  /** Se pidió contraseña de usuario para abrir el documento. */
  passwordProtected: boolean;
}

export function createReport(file: File, engineVersion: string): AnalysisReport {
  return {
    generatedAt: new Date().toISOString(),
    engineVersion,
    file: {
      name: file.name,
      size: file.size,
      mimeType: file.type || 'application/pdf',
      lastModified: file.lastModified || null,
    },
    hashes: null,
    structure: null,
    metadata: null,
    document: null,
    pages: null,
    annotations: null,
    forms: null,
    resources: null,
    navigation: null,
    security: null,
    signatures: null,
    objects: null,
    findings: [],
    steps: [],
    totalDurationMs: 0,
  };
}
