import { createContext, useContext } from 'react';
import type { StreamPreview } from '@/core/model/progress';
import type { AnalysisReport, ReportSectionId } from '@/core/model/report';
import type { RouteOptions } from './route';

export interface ReportContextValue {
  report: AnalysisReport;
  file: File;
  /** Contraseña usada en el análisis (solo en memoria), para el visor. */
  password: string | null;
  /** Opciones de la ruta actual (p. ej. la página pedida al visor). */
  route: RouteOptions;
  navigate: (section: ReportSectionId, options?: RouteOptions) => void;
  previewStream: (ref: string) => Promise<StreamPreview>;
  /** Idioma activo: forma parte del valor para que las secciones se rendericen de nuevo al cambiarlo. */
  language: string;
}

export const ReportContext = createContext<ReportContextValue | null>(null);

export function useReport(): ReportContextValue {
  const value = useContext(ReportContext);
  if (!value) throw new Error('useReport must be used inside <ReportContext.Provider>.');
  return value;
}
