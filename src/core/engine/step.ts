import type { Message } from '../model/message';
import type { AnalysisContext } from './context';

/** Recursos que un paso necesita para poder ejecutarse. */
export type StepRequirement = 'pdfjs' | 'pdflib';

export interface StepProgress {
  /**
   * Informa el avance del paso.
   * @param message Mensaje para el usuario (p. ej. «Analizando página 3 de 40»).
   * @param fraction Avance 0..1, o null si no se puede estimar.
   */
  report(message: Message, fraction?: number | null): void;
  /** Cede el hilo para que los mensajes de progreso lleguen a la UI. */
  yield(): Promise<void>;
}

/**
 * Un paso del análisis. Para añadir un análisis nuevo basta con crear un
 * objeto que cumpla esta interfaz y registrarlo en `analyzers/index.ts`.
 */
export interface AnalysisStep {
  id: string;
  /** Mensaje mostrado mientras el paso se ejecuta. */
  label: Message;
  /** Peso relativo para calcular el progreso global. */
  weight: number;
  requires?: StepRequirement[];
  run(ctx: AnalysisContext, progress: StepProgress): Promise<void>;
}
