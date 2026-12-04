import {
  ChevronLeft,
  ChevronRight,
  FileWarning,
  Highlighter,
  Maximize,
  MoveHorizontal,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnnotationInfo } from '@/core/model/report';
import { useReport } from '@/features/report/ReportContext';
import { cx } from '@/lib/cx';
import { formatPercent } from '@/lib/format';
import { Button, EmptyState, ProgressBar, SectionHeader, layout } from '@/ui';
import { PageView } from './PageView';
import { openViewerDocument, PasswordRequiredError } from './pdfViewerDocument';
import styles from './ViewerSection.module.css';

/** Puntos PDF (1/72") → píxeles CSS (1/96"): «100 %» es el tamaño real impreso. */
const CSS_UNITS = 96 / 72;
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const PAGE_GAP = 16;
/** Margen alrededor del área visible en el que ya se renderizan páginas. */
const PRERENDER_MARGIN = '800px 0px';

type ZoomMode = 'width' | 'page' | number;

type LoadState =
  | { status: 'loading'; progress: number | null }
  | { status: 'ready'; doc: PDFDocumentProxy }
  | { status: 'error'; passwordRequired: boolean; message: string };

export function ViewerSection() {
  const { t } = useTranslation('viewer');
  const { report, file, password, route } = useReport();
  const [load, setLoad] = useState<LoadState>({ status: 'loading', progress: null });

  useEffect(() => {
    // El informe se monta de nuevo con cada análisis: file y password no cambian aquí.
    let cancelled = false;
    openViewerDocument(file, password, (progress) => !cancelled && setLoad({ status: 'loading', progress })).then(
      (doc) => !cancelled && setLoad({ status: 'ready', doc }),
      (error: unknown) =>
        !cancelled &&
        setLoad({
          status: 'error',
          passwordRequired: error instanceof PasswordRequiredError || (error instanceof Error && error.name === 'PasswordException'),
          message: error instanceof Error ? error.message : String(error),
        }),
    );
    return () => {
      cancelled = true;
    };
  }, [file, password]);

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('title')} description={t('description')} />
      {load.status === 'loading' && (
        <div className={styles.loading} role="status">
          <ProgressBar value={load.progress} label={t('loading')} />
          <p>{load.progress === null ? t('loading') : t('loadingProgress', { percent: Math.round(load.progress * 100) })}</p>
        </div>
      )}
      {load.status === 'error' && (
        <EmptyState icon={<FileWarning />} title={t('error')}>
          {load.passwordRequired ? t('passwordMissing') : load.message}
        </EmptyState>
      )}
      {load.status === 'ready' && (
        <Viewer doc={load.doc} pages={report.pages} annotations={report.annotations ?? []} initialPage={route.page ?? 1} />
      )}
    </div>
  );
}

interface ViewerProps {
  doc: PDFDocumentProxy;
  pages: { width: number; height: number; rotation: number }[] | null;
  annotations: AnnotationInfo[];
  initialPage: number;
}

function Viewer({ doc, pages, annotations, initialPage }: ViewerProps) {
  const { t } = useTranslation('viewer');
  const scrollRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<ZoomMode>('width');
  const [rotation, setRotation] = useState(0);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [current, setCurrent] = useState(clampPage(initialPage, doc.numPages));
  // Texto que el usuario escribe en el número de página (null: muestra la actual).
  const [draft, setDraft] = useState<string | null>(null);
  const [visible, setVisible] = useState<ReadonlySet<number>>(() => new Set([current]));
  const [box, setBox] = useState({ width: 0, height: 0 });

  // Tamaño de cada página (pt) según el informe; si falta, el de la primera (o Carta).
  const estimates = useMemo(() => {
    const fallback = pages?.[0] ?? { width: 612, height: 792, rotation: 0 };
    return Array.from({ length: doc.numPages }, (_, i) => {
      const p = pages?.[i] ?? fallback;
      return { width: p.width, height: p.height, rotate: p.rotation };
    });
  }, [doc.numPages, pages]);

  const byPage = useMemo(() => {
    const map = new Map<number, AnnotationInfo[]>();
    for (const a of annotations) {
      if (a.subtype === 'Popup' || !a.rect) continue;
      map.set(a.page, [...(map.get(a.page) ?? []), a]);
    }
    return map;
  }, [annotations]);

  // El ancho disponible decide la escala de «ajustar al ancho» y «página completa».
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = useMemo(() => {
    if (typeof zoom === 'number') return zoom * CSS_UNITS;
    const ref = estimates[current - 1];
    const quarter = ((ref.rotate + rotation) / 90) % 2 === 1;
    const [w, h] = quarter ? [ref.height, ref.width] : [ref.width, ref.height];
    // Escala en px CSS por punto PDF.
    const fitWidth = (box.width - PAGE_GAP * 2) / w;
    const fit = zoom === 'width' ? fitWidth : Math.min(fitWidth, (box.height - PAGE_GAP * 2) / h);
    return Math.max(0.1 * CSS_UNITS, Math.min(fit, 10 * CSS_UNITS));
    // La escala de ajuste no debe cambiar al desplazarse: se fija con la página actual al elegirla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, box, rotation, estimates]);

  // Hasta conocer el tamaño del área no se colocan las páginas (la escala de ajuste depende de él).
  const measured = box.width > 0;

  // Páginas cerca del área visible (se renderizan) y página actual (la más visible).
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !measured) return;
    const ratios = new Map<number, number>();
    const near = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const next = new Set(prev);
          for (const e of entries) {
            const n = Number((e.target as HTMLElement).dataset.page);
            if (e.isIntersecting) next.add(n);
            else next.delete(n);
          }
          return next;
        });
      },
      { root, rootMargin: PRERENDER_MARGIN },
    );
    const inView = new IntersectionObserver(
      (entries) => {
        for (const e of entries) ratios.set(Number((e.target as HTMLElement).dataset.page), e.intersectionRatio);
        let best = 0;
        let bestRatio = 0;
        for (const [n, r] of ratios) if (r > bestRatio || (r === bestRatio && n < best)) [best, bestRatio] = [n, r];
        if (best) setCurrent(best);
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    for (const el of root.querySelectorAll<HTMLElement>('[data-page]')) {
      near.observe(el);
      inView.observe(el);
    }
    return () => {
      near.disconnect();
      inView.disconnect();
    };
  }, [doc, measured]);

  const goTo = useCallback(
    (page: number, behavior: ScrollBehavior = 'smooth') => {
      const target = clampPage(page, doc.numPages);
      const el = scrollRef.current?.querySelector<HTMLElement>(`[data-page="${target}"]`);
      if (!el || !scrollRef.current) return;
      scrollRef.current.scrollTo({ top: el.offsetTop - PAGE_GAP, behavior });
      setCurrent(target);
    },
    [doc.numPages],
  );

  // Mantiene la página actual a la vista al cambiar la escala o el giro. Al abrir,
  // la página actual es la pedida desde otra sección («Ver página»).
  const anchor = useRef(current);
  useLayoutEffect(() => {
    anchor.current = current;
  }, [current]);
  useLayoutEffect(() => {
    if (measured) goTo(anchor.current, 'instant');
  }, [measured, scale, rotation, goTo]);

  const zoomBy = (direction: 1 | -1) => {
    const now = scale / CSS_UNITS;
    const next =
      direction > 0 ? (ZOOM_STEPS.find((z) => z > now + 0.01) ?? ZOOM_STEPS.at(-1)!) : ([...ZOOM_STEPS].reverse().find((z) => z < now - 0.01) ?? ZOOM_STEPS[0]);
    setZoom(next);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, select, textarea')) return;
    if (e.key === 'PageDown' || (e.key === 'ArrowRight' && !e.altKey)) {
      e.preventDefault();
      goTo(current + 1);
    } else if (e.key === 'PageUp' || (e.key === 'ArrowLeft' && !e.altKey)) {
      e.preventDefault();
      goTo(current - 1);
    } else if (e.key === 'Home' && e.ctrlKey) {
      goTo(1);
    } else if (e.key === 'End' && e.ctrlKey) {
      goTo(doc.numPages);
    }
  };

  return (
    <div className={styles.viewer}>
      <div className={styles.toolbar} role="toolbar" aria-label={t('toolbar')}>
        <div className={styles.group}>
          <Button size="sm" variant="ghost" iconOnly icon={<ChevronLeft />} onClick={() => goTo(current - 1)} disabled={current <= 1}>
            {t('previous')}
          </Button>
          <form
            className={styles.pageForm}
            onSubmit={(e) => {
              e.preventDefault();
              goTo(Number(draft) || current);
              setDraft(null);
            }}
          >
            <input
              className={styles.pageInput}
              inputMode="numeric"
              aria-label={t('pageNumber')}
              value={draft ?? String(current)}
              onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
              onBlur={() => setDraft(null)}
            />
            <span className={styles.pageTotal}>{t('ofPages', { total: doc.numPages })}</span>
          </form>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            icon={<ChevronRight />}
            onClick={() => goTo(current + 1)}
            disabled={current >= doc.numPages}
          >
            {t('next')}
          </Button>
        </div>

        <div className={styles.group}>
          <Button size="sm" variant="ghost" iconOnly icon={<ZoomOut />} onClick={() => zoomBy(-1)} disabled={scale / CSS_UNITS <= ZOOM_STEPS[0]}>
            {t('zoomOut')}
          </Button>
          <output className={styles.zoomValue} aria-label={t('zoom')}>
            {formatPercent(scale / CSS_UNITS)}
          </output>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            icon={<ZoomIn />}
            onClick={() => zoomBy(1)}
            disabled={scale / CSS_UNITS >= ZOOM_STEPS.at(-1)!}
          >
            {t('zoomIn')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            icon={<MoveHorizontal />}
            aria-pressed={zoom === 'width'}
            className={cx(zoom === 'width' && styles.pressed)}
            onClick={() => setZoom('width')}
          >
            {t('fitWidth')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            icon={<Maximize />}
            aria-pressed={zoom === 'page'}
            className={cx(zoom === 'page' && styles.pressed)}
            onClick={() => setZoom('page')}
          >
            {t('fitPage')}
          </Button>
        </div>

        <div className={styles.group}>
          <Button size="sm" variant="ghost" iconOnly icon={<RotateCw />} onClick={() => setRotation((r) => (r + 90) % 360)}>
            {t('rotate')}
          </Button>
          {byPage.size > 0 && (
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              icon={<Highlighter />}
              aria-pressed={showAnnotations}
              className={cx(showAnnotations && styles.pressed)}
              onClick={() => setShowAnnotations((v) => !v)}
            >
              {t('annotations')}
            </Button>
          )}
        </div>
      </div>

      <div
        ref={scrollRef}
        className={styles.scroller}
        tabIndex={0}
        role="region"
        aria-label={t('pages')}
        onKeyDown={onKeyDown}
        style={{ ['--page-gap' as string]: `${PAGE_GAP}px` }}
      >
        {measured && estimates.map((estimate, i) => (
          <PageView
            key={i + 1}
            doc={doc}
            number={i + 1}
            scale={scale}
            rotation={rotation}
            estimate={estimate}
            active={visible.has(i + 1)}
            annotations={byPage.get(i + 1) ?? EMPTY}
            showAnnotations={showAnnotations}
          />
        ))}
      </div>
    </div>
  );
}

const EMPTY: AnnotationInfo[] = [];

function clampPage(page: number, total: number) {
  return Math.min(Math.max(1, Math.round(page) || 1), total);
}
