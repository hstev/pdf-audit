/**
 * pdf.js en el hilo principal, solo para el visor. El análisis usa su propia
 * copia dentro del Web Worker; aquí pdf.js lanza su worker de parseo y pinta
 * en un <canvas>.
 */

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { cachedDocument, storeDocument } from './viewerCache';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };

/** Recursos servidos por el plugin `pdfjsAssets` (vite.config.ts). */
const assets = (folder: string) => `${import.meta.env.BASE_URL}pdfjs/${folder}/`;

/** El documento está cifrado y no hay contraseña (o no es válida). */
export class PasswordRequiredError extends Error {}

type ProgressListener = (fraction: number | null) => void;
const listeners = new Set<ProgressListener>();

/** Abre (o reutiliza) el documento del archivo analizado. */
export function openViewerDocument(file: File, password: string | null, onProgress: ProgressListener): Promise<PDFDocumentProxy> {
  listeners.add(onProgress);
  const done = () => listeners.delete(onProgress);
  const cached = cachedDocument(file, password);
  const promise = cached ?? load(file, password);
  promise.then(done, done);
  return promise;
}

function load(file: File, password: string | null): Promise<PDFDocumentProxy> {
  let task: pdfjs.PDFDocumentLoadingTask | null = null;
  let destroyed = false;

  const promise = file.arrayBuffer().then(
    (buffer) =>
      new Promise<PDFDocumentProxy>((resolve, reject) => {
        if (destroyed) return reject(new Error('cancelled'));
        task = pdfjs.getDocument({
          data: new Uint8Array(buffer),
          cMapUrl: assets('cmaps'),
          cMapPacked: true,
          standardFontDataUrl: assets('standard_fonts'),
          wasmUrl: assets('wasm'),
          iccUrl: assets('iccs'),
          // Solo se muestra el documento: pdf.js no ejecuta su JavaScript y no se interpretan formularios XFA.
          enableXfa: false,
          verbosity: pdfjs.VerbosityLevel.ERRORS,
        });
        task.onPassword = (provide: (password: string) => void, reason: number) => {
          if (password !== null && reason === pdfjs.PasswordResponses.NEED_PASSWORD) {
            provide(password);
          } else {
            reject(new PasswordRequiredError());
            void task?.destroy();
          }
        };
        task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
          for (const listener of listeners) listener(total ? Math.min(1, loaded / total) : null);
        };
        task.promise.then(resolve, reject);
      }),
  );

  storeDocument({
    file,
    password,
    promise,
    destroy: async () => {
      destroyed = true;
      await (task as pdfjs.PDFDocumentLoadingTask | null)?.destroy();
    },
  });
  return promise;
}
