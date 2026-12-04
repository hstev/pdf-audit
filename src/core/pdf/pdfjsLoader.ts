/**
 * Carga pdf.js dentro del Web Worker de análisis.
 *
 * pdf.js suele lanzar su propio worker; como ya estamos en uno, se registra
 * el manejador del worker en el mismo hilo ("fake worker") para no anidar
 * workers y no depender del DOM.
 */

// Se usa la compilación "legacy": incluye polyfills de APIs muy recientes
// (Math.sumPrecise, Uint8Array#toHex…) que no todos los navegadores tienen.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';

(globalThis as unknown as { pdfjsWorker: unknown }).pdfjsWorker = pdfjsWorker;

export { pdfjs };

export const PASSWORD_INCORRECT = pdfjs.PasswordResponses.INCORRECT_PASSWORD;

export function openWithPdfjs(data: Uint8Array) {
  const params: DocumentInitParameters & { disableWorkerRendering: boolean } = {
    // pdf.js puede transferir el buffer: se le entrega una copia.
    data: data.slice(),
    useWorkerFetch: false,
    disableFontFace: true,
    useSystemFonts: false,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    disableWorkerRendering: true,
    stopAtErrors: false,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  };
  return pdfjs.getDocument(params);
}
