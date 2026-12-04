import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StreamPreview } from '@/core/model/progress';
import type { AnalysisReport, ReportSectionId } from '@/core/model/report';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/format';
import { Badge, ErrorBoundary, Spinner } from '@/ui';
import { ReportContext, type ReportContextValue } from './ReportContext';
import { buildHash, parseHash, type RouteOptions } from './route';
import { SECTIONS } from './sectionRegistry';
import styles from './ReportScreen.module.css';

interface ReportScreenProps {
  report: AnalysisReport;
  file: File;
  password: string | null;
  previewStream: (ref: string) => Promise<StreamPreview>;
}

const isSection = (id: string): id is ReportSectionId => SECTIONS.some((s) => s.id === id);
const currentRoute = () => parseHash(window.location.hash, isSection);

export function ReportScreen({ report, file, password, previewStream }: ReportScreenProps) {
  const { t, i18n } = useTranslation(['report', 'common']);
  const [route, setRoute] = useState(currentRoute);
  const active = route.section;
  const mainRef = useRef<HTMLElement>(null);
  const focusOnChange = useRef(false);

  // La sección activa se refleja en la URL (#/firmas…) para enlazar y usar «atrás».
  useEffect(() => {
    const onHash = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.querySelector('nav [aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (!focusOnChange.current) return;
    focusOnChange.current = false;
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
    mainRef.current?.querySelector<HTMLElement>('[data-section-title]')?.focus({ preventScroll: true });
  }, [active]);

  const navigate = useCallback((section: ReportSectionId, options: RouteOptions = {}) => {
    focusOnChange.current = true;
    const hash = buildHash(section, options);
    if (window.location.hash !== hash) window.location.hash = hash.slice(1);
    setRoute({ section, options });
  }, []);

  const language = i18n.resolvedLanguage ?? i18n.language;
  const context = useMemo<ReportContextValue>(
    () => ({ report, file, password, route: route.options, navigate, previewStream, language }),
    [report, file, password, route.options, navigate, previewStream, language],
  );
  const groups = useMemo(() => [...new Set(SECTIONS.map((s) => s.group))], []);
  const Section = SECTIONS.find((s) => s.id === active)?.component ?? SECTIONS[0].component;

  return (
    <ReportContext.Provider value={context}>
      <div className={styles.layout}>
        <nav className={styles.sidebar} aria-label={t('nav.label')}>
          <div className={styles.docCard}>
            <p className={styles.docName} title={file.name}>
              {file.name}
            </p>
            <p className={styles.docMeta}>
              {formatBytes(file.size)} · PDF {report.structure?.effectiveVersion ?? '?'} ·{' '}
              {t('nav.pagesShort', { count: report.document?.pageCount ?? 0 })}
            </p>
          </div>
          {groups.map((group) => (
            <div key={group} className={styles.group}>
              <p className={styles.groupLabel}>{t(`nav.groups.${group}`)}</p>
              <ul role="list">
                {SECTIONS.filter((s) => s.group === group).map((s) => {
                  const badge = s.badge?.(report);
                  const Icon = s.icon;
                  return (
                    <li key={s.id}>
                      <a
                        href={buildHash(s.id)}
                        className={cx(styles.link, active === s.id && styles.active)}
                        aria-current={active === s.id ? 'page' : undefined}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(s.id);
                        }}
                      >
                        <Icon aria-hidden="true" />
                        <span className={styles.linkLabel}>{t(`nav.sections.${s.id}`)}</span>
                        {badge && <Badge tone={badge.tone}>{badge.text}</Badge>}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <main ref={mainRef} className={styles.main} id="contenido">
          <ErrorBoundary resetKey={active}>
            <Suspense fallback={<Spinner label={t('common:ui.loading')} />}>
              <Section />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </ReportContext.Provider>
  );
}
