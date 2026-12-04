/// <reference lib="webworker" />
/**
 * Web Worker de análisis: lee el archivo, ejecuta el pipeline y responde
 * consultas posteriores (vista previa de flujos) sin bloquear la interfaz.
 */

import { PDFRawStream, PDFRef, decodePDFRawStream } from 'pdf-lib';
import { ANALYSIS_STEPS } from '@/core/analyzers';
import { createReport, type AnalysisContext } from '@/core/engine/context';
import { runPipeline } from '@/core/engine/pipeline';
import { errorMessage, msg, type Message } from '@/core/model/message';
import type { ClientCommand, StreamPreview, WorkerReply } from '@/core/model/progress';
import { looksBinary } from '@/core/util/bytes';

declare const self: DedicatedWorkerGlobalScope;

const ENGINE_VERSION = '1.0.0';
const PREVIEW_LIMIT = 256 * 1024;

let current: AnalysisContext | null = null;
let passwordResolver: ((password: string | null) => void) | null = null;

const post = (message: WorkerReply) => self.postMessage(message);

self.onmessage = (event: MessageEvent<ClientCommand>) => {
  const command = event.data;
  switch (command.type) {
    case 'analyze':
      void analyze(command.file);
      break;
    case 'password':
      passwordResolver?.(command.password);
      passwordResolver = null;
      break;
    case 'stream-preview':
      post({
        type: 'stream-preview-result',
        requestId: command.requestId,
        result: previewStream(command.ref, Math.min(command.maxBytes, PREVIEW_LIMIT)),
      });
      break;
  }
};

async function analyze(file: File) {
  try {
    const bytes = await readWithProgress(file);
    const ctx: AnalysisContext = {
      bytes,
      report: createReport(file, ENGINE_VERSION),
      requestPassword: (retry) =>
        new Promise((resolve) => {
          passwordResolver = resolve;
          post({ type: 'password-required', retry });
        }),
      pdfjs: null,
      pdflib: null,
      passwordProtected: false,
    };
    current = ctx;
    await runPipeline(ANALYSIS_STEPS, ctx, post);
    post({ type: 'done', report: ctx.report });
  } catch (error) {
    post({ type: 'fatal', message: errorMessage(error) });
  }
}

/** Lee el archivo por bloques e informa el porcentaje cargado. */
async function readWithProgress(file: File): Promise<Uint8Array> {
  const total = file.size;
  const buffer = new Uint8Array(total);
  const reader = file.stream().getReader();
  let loaded = 0;
  let lastEmit = 0;
  post({ type: 'load-progress', loaded: 0, total });
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer.set(value, loaded);
    loaded += value.length;
    const now = performance.now();
    if (now - lastEmit > 50 || loaded === total) {
      lastEmit = now;
      post({ type: 'load-progress', loaded, total });
    }
  }
  return loaded === total ? buffer : buffer.subarray(0, loaded);
}

function previewStream(ref: string, maxBytes: number): StreamPreview | { error: Message } {
  const doc = current?.pdflib;
  if (!doc) return { error: msg('errors.documentNotLoaded') };
  const [num, gen] = ref.split(' ').map(Number);
  const obj = doc.context.lookup(PDFRef.of(num, gen));
  if (!(obj instanceof PDFRawStream)) return { error: msg('errors.notAStream') };

  let data: Uint8Array = obj.contents;
  let decoded = false;
  let error: Message | null = null;
  try {
    data = decodePDFRawStream(obj).decode();
    decoded = true;
  } catch (e) {
    error = msg('errors.decompressFailed', { message: e instanceof Error ? e.message : String(e) });
  }
  if (doc.context.trailerInfo.Encrypt) {
    error = msg('errors.encryptedStream');
  }

  const shown = data.subarray(0, maxBytes);
  const isBinary = looksBinary(shown);
  const text = isBinary ? hexDump(shown.subarray(0, 4096)) : new TextDecoder('latin1').decode(shown);
  return { ref, decoded, totalBytes: data.length, shownBytes: isBinary ? Math.min(4096, shown.length) : shown.length, isBinary, text, error };
}

function hexDump(bytes: Uint8Array): string {
  const lines: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 16) {
    const row = bytes.subarray(offset, offset + 16);
    const hex = [...row].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = [...row].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
    lines.push(`${offset.toString(16).padStart(8, '0')}  ${hex.padEnd(47)}  ${ascii}`);
  }
  return lines.join('\n');
}
