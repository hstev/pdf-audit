/**
 * Cliente del worker de análisis. Aísla a la UI del protocolo de mensajes:
 * los componentes solo trabajan con callbacks y promesas tipadas.
 */

import { MessageError, msg, type Message } from '@/core/model/message';
import type { EngineEvent, StreamPreview, WorkerReply } from '@/core/model/progress';

const KNOWN_TYPES = new Set<string>([
  'load-progress',
  'steps',
  'step-progress',
  'step-status',
  'password-required',
  'done',
  'fatal',
  'stream-preview-result',
]);

export type EngineListener = (event: EngineEvent) => void;

export class AnalysisClient {
  private worker: Worker;
  private nextRequest = 1;
  private pending = new Map<number, (result: StreamPreview | { error: Message }) => void>();

  private readonly listener: EngineListener;

  constructor(listener: EngineListener) {
    this.listener = listener;
    this.worker = new Worker(new URL('../worker/analysis.worker.ts', import.meta.url), {
      type: 'module',
      name: 'pdf-audit-analysis',
    });
    this.worker.onmessage = (event: MessageEvent<WorkerReply>) => this.handle(event.data);
    this.worker.onerror = (event) => {
      this.listener({
        type: 'fatal',
        message: event.message ? msg('errors.raw', { message: event.message }) : msg('errors.workerCrashed'),
      });
    };
  }

  analyze(file: File): void {
    this.worker.postMessage({ type: 'analyze', file });
  }

  sendPassword(password: string | null): void {
    this.worker.postMessage({ type: 'password', password });
  }

  previewStream(ref: string, maxBytes = 64 * 1024): Promise<StreamPreview> {
    const requestId = this.nextRequest++;
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, (result) =>
        'ref' in result ? resolve(result) : reject(new MessageError(result.error)),
      );
      this.worker.postMessage({ type: 'stream-preview', requestId, ref, maxBytes });
    });
  }

  dispose(): void {
    this.worker.terminate();
    this.pending.clear();
  }

  private handle(message: WorkerReply) {
    // pdf.js se registra también en el worker y envía sus propios mensajes
    // ({ targetName, action }): se ignora todo lo que no sea del protocolo.
    if (!message || typeof message !== 'object' || !KNOWN_TYPES.has((message as { type?: string }).type ?? '')) return;
    if (message.type === 'stream-preview-result') {
      this.pending.get(message.requestId)?.(message.result);
      this.pending.delete(message.requestId);
      return;
    }
    this.listener(message);
  }
}
