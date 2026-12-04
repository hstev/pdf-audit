import type { Message } from './message';
import type { AnalysisReport, StepRecord } from './report';

/** Mensajes que el motor emite mientras trabaja. */
export type EngineEvent =
  | { type: 'load-progress'; loaded: number; total: number }
  | { type: 'steps'; steps: StepRecord[] }
  | {
      type: 'step-progress';
      stepId: string;
      /** Fracción 0..1 del paso actual, o null si es indeterminado. */
      fraction: number | null;
      message: Message;
      overall: number;
    }
  | { type: 'step-status'; step: StepRecord; overall: number }
  | { type: 'password-required'; retry: boolean }
  | { type: 'done'; report: AnalysisReport }
  | { type: 'fatal'; message: Message };

/** Mensajes de la UI hacia el worker. */
export type ClientCommand =
  | { type: 'analyze'; file: File }
  | { type: 'password'; password: string | null }
  | { type: 'stream-preview'; requestId: number; ref: string; maxBytes: number };

export type WorkerReply =
  | EngineEvent
  | {
      type: 'stream-preview-result';
      requestId: number;
      result: StreamPreview | { error: Message };
    };

export interface StreamPreview {
  ref: string;
  decoded: boolean;
  totalBytes: number;
  shownBytes: number;
  isBinary: boolean;
  text: string;
  error: Message | null;
}
