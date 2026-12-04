import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { MessageError, msg, type Message } from '@/core/model/message';
import type { EngineEvent, StreamPreview } from '@/core/model/progress';
import type { AnalysisReport, StepRecord } from '@/core/model/report';
import { releaseViewerDocument } from '@/features/viewer/viewerCache';
import { AnalysisClient } from '@/services/analysisClient';

export type Phase = 'idle' | 'loading' | 'analyzing' | 'done' | 'error';

export interface AnalysisState {
  phase: Phase;
  file: File | null;
  load: { loaded: number; total: number };
  steps: StepRecord[];
  current: { stepId: string; message: Message; fraction: number | null } | null;
  overall: number;
  report: AnalysisReport | null;
  error: Message | null;
  password: { required: boolean; retry: boolean };
}

type Action = { type: 'start'; file: File } | { type: 'reset' } | { type: 'password-sent' } | EngineEvent;

const initialState: AnalysisState = {
  phase: 'idle',
  file: null,
  load: { loaded: 0, total: 0 },
  steps: [],
  current: null,
  overall: 0,
  report: null,
  error: null,
  password: { required: false, retry: false },
};

function reducer(state: AnalysisState, action: Action): AnalysisState {
  switch (action.type) {
    case 'start':
      return { ...initialState, phase: 'loading', file: action.file, load: { loaded: 0, total: action.file.size } };
    case 'reset':
      return initialState;
    case 'load-progress':
      return { ...state, load: { loaded: action.loaded, total: action.total } };
    case 'steps':
      return { ...state, phase: 'analyzing', steps: action.steps };
    case 'step-status':
      return {
        ...state,
        overall: action.overall,
        steps: state.steps.map((s) => (s.id === action.step.id ? action.step : s)),
        current:
          action.step.status === 'running'
            ? { stepId: action.step.id, message: action.step.label, fraction: 0 }
            : state.current,
      };
    case 'step-progress':
      return {
        ...state,
        overall: action.overall,
        current: { stepId: action.stepId, message: action.message, fraction: action.fraction },
      };
    case 'password-required':
      return { ...state, password: { required: true, retry: action.retry } };
    case 'password-sent':
      return { ...state, password: { required: false, retry: false } };
    case 'done':
      return { ...state, phase: 'done', report: action.report, overall: 1, current: null };
    case 'fatal':
      return { ...state, phase: 'error', error: action.message };
    default:
      return state;
  }
}

/** Orquesta el ciclo de vida del análisis y expone su estado a la UI. */
export function useAnalysis() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const clientRef = useRef<AnalysisClient | null>(null);
  // La contraseña solo vive en memoria: la necesita también el visor del documento.
  const [password, setPassword] = useState<string | null>(null);

  const dispose = () => {
    clientRef.current?.dispose();
    clientRef.current = null;
  };

  useEffect(() => dispose, []);

  const start = useCallback((file: File) => {
    dispose();
    setPassword(null);
    releaseViewerDocument();
    dispatch({ type: 'start', file });
    const client = new AnalysisClient(dispatch);
    clientRef.current = client;
    client.analyze(file);
  }, []);

  const reset = useCallback(() => {
    dispose();
    setPassword(null);
    releaseViewerDocument();
    dispatch({ type: 'reset' });
  }, []);

  const submitPassword = useCallback((value: string | null) => {
    clientRef.current?.sendPassword(value);
    if (value !== null) setPassword(value);
    dispatch({ type: 'password-sent' });
  }, []);

  const previewStream = useCallback((ref: string): Promise<StreamPreview> => {
    if (!clientRef.current) return Promise.reject(new MessageError(msg('errors.noActiveAnalysis')));
    return clientRef.current.previewStream(ref);
  }, []);

  return { state, start, reset, submitPassword, previewStream, password };
}
