import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import { memo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnnotationInfo } from '@/core/model/report';
import { annotationLabel } from '@/features/report/sections/annotationLabel';
import { Spinner } from '@/ui';
import { pdfjs } from './pdfViewerDocument';
import styles from './ViewerSection.module.css';

/** Límite de píxeles por lienzo: los navegadores fallan con lienzos enormes. */
const MAX_CANVAS_PIXELS = 16_777_216;

interface PageViewProps {
  doc: PDFDocumentProxy;
  number: number;
  /** Escala en píxeles CSS por punto PDF. */
  scale: number;
  /** Giro elegido por el usuario (se suma al /Rotate de la página). */
  rotation: number;
  /** Tamaño provisional en px antes de conocer la página (sin girar, escala 1). */
  estimate: { width: number; height: number; rotate: number };
  /** Se renderiza solo cuando está cerca del área visible. */
  active: boolean;
  annotations: AnnotationInfo[];
  showAnnotations: boolean;
}

type State = 'idle' | 'rendering' | 'done' | 'error';

export const PageView = memo(function PageView({
  doc,
  number,
  scale,
  rotation,
  estimate,
  active,
  annotations,
  showAnnotations,
}: PageViewProps) {
  const { t } = useTranslation('viewer');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [state, setState] = useState<State>('idle');
  // Tras el primer pintado, los repintados (zoom, giro) no tapan la página con el indicador.
  const [drawn, setDrawn] = useState(false);

  // La página se pide una sola vez; pdf.js la mantiene en su caché.
  useEffect(() => {
    if (!active || page) return;
    let cancelled = false;
    doc.getPage(number).then(
      (p) => !cancelled && setPage(p),
      () => !cancelled && setState('error'),
    );
    return () => {
      cancelled = true;
    };
  }, [active, doc, number, page]);

  const viewport = page?.getViewport({ scale, rotation: (page.rotate + rotation) % 360 }) ?? null;

  useEffect(() => {
    const canvas = canvasRef.current;
    const textContainer = textRef.current;
    if (!active || !page || !viewport || !canvas || !textContainer) return;

    let renderTask: RenderTask | null = null;
    let textLayer: InstanceType<typeof pdfjs.TextLayer> | null = null;
    let cancelled = false;
    setState('rendering');

    const ratio = window.devicePixelRatio || 1;
    const pixels = viewport.width * viewport.height * ratio * ratio;
    const outputScale = pixels > MAX_CANVAS_PIXELS ? Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)) : ratio;
    // Se pinta en un lienzo nuevo y se intercambia al terminar: no hay parpadeo al hacer zoom.
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.floor(viewport.width * outputScale);
    offscreen.height = Math.floor(viewport.height * outputScale);

    renderTask = page.render({
      canvas: offscreen,
      viewport,
      transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
    });

    textContainer.replaceChildren();
    textLayer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: textContainer, viewport });

    Promise.all([renderTask.promise, textLayer.render()]).then(
      () => {
        if (cancelled) return;
        canvas.width = offscreen.width;
        canvas.height = offscreen.height;
        canvas.getContext('2d')?.drawImage(offscreen, 0, 0);
        offscreen.width = offscreen.height = 0;
        setState('done');
        setDrawn(true);
      },
      (error: unknown) => {
        if (cancelled || (error instanceof Error && error.name === 'RenderingCancelledException')) return;
        setState('error');
      },
    );

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
    // viewport se deriva de page, scale y rotation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, page, scale, rotation]);

  // Antes de conocer la página se usa el tamaño del informe para reservar el hueco.
  const quarter = ((estimate.rotate + rotation) / 90) % 2 === 1;
  const width = viewport?.width ?? (quarter ? estimate.height : estimate.width) * scale;
  const height = viewport?.height ?? (quarter ? estimate.width : estimate.height) * scale;

  return (
    <div
      className={styles.page}
      data-page={number}
      style={{
        width,
        height,
        ['--scale-factor' as string]: viewport?.scale ?? scale,
        ['--total-scale-factor' as string]: viewport?.scale ?? scale,
      }}
      role="group"
      aria-label={t('page', { page: number })}
    >
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      <div ref={textRef} className="textLayer" />
      {viewport && showAnnotations && (
        <div className={styles.annotations} aria-hidden="true">
          {annotations.map((a) => {
            if (!a.rect) return null;
            const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]) as [number, number];
            const [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]) as [number, number];
            const label = t('annotationAt', { type: annotationLabel(a.subtype), page: number });
            return (
              <span
                key={a.id}
                className={styles.annotation}
                data-subtype={a.subtype}
                title={a.contents ? `${label}\n${a.contents}` : label}
                style={{
                  left: Math.min(x1, x2),
                  top: Math.min(y1, y2),
                  width: Math.max(2, Math.abs(x2 - x1)),
                  height: Math.max(2, Math.abs(y2 - y1)),
                }}
              />
            );
          })}
        </div>
      )}
      {(state === 'error' || (state !== 'done' && !drawn)) && (
        <div className={styles.pageStatus}>
          {state === 'error' ? (
            <span>{t('renderError', { page: number })}</span>
          ) : (
            <Spinner label={t('rendering', { page: number })} size={20} />
          )}
        </div>
      )}
    </div>
  );
});
