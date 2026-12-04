import { Download, FilePlus2, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PasswordDialog } from '@/features/analysis/PasswordDialog';
import { ProcessingScreen } from '@/features/analysis/ProcessingScreen';
import { useAnalysis } from '@/features/analysis/useAnalysis';
import { ReportScreen } from '@/features/report/ReportScreen';
import { UploadScreen } from '@/features/upload/UploadScreen';
import { baseName, downloadJson } from '@/lib/download';
import { useTheme } from '@/lib/useTheme';
import { useMessage } from '@/i18n/useMessage';
import { Button, EmptyState } from '@/ui';
import { GitHubLink } from './GitHubLink';
import { LanguageSwitcher } from './LanguageSwitcher';
import styles from './App.module.css';

export function App() {
  const { t } = useTranslation();
  const tm = useMessage();
  const { state, start, reset, submitPassword, previewStream, password } = useAnalysis();
  const theme = useTheme();
  const { phase, report, file } = state;

  const exportReport = () => {
    if (report && file) downloadJson(report, `${baseName(file.name)}.${t('app.exportSuffix')}.json`);
  };
  const newAnalysis = () => {
    history.replaceState(null, '', window.location.pathname);
    reset();
  };

  return (
    <>
      <a href="#contenido" className={styles.skip}>
        {t('app.skipToContent')}
      </a>
      <header className={styles.header}>
        <div className={styles.brand}>
          <img className={styles.mark} src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={32} height={32} />
          <span className={styles.brandText}>
            <span className={styles.brandName}>{t('app.name')}</span>
            <span className={styles.brandTag}>{t('app.tagline')}</span>
          </span>
        </div>
        <div className={styles.actions}>
          {phase === 'done' && (
            <>
              {/* En pantallas estrechas solo se ve el icono; el texto sigue disponible para lectores de pantalla. */}
              <Button size="sm" icon={<Download />} onClick={exportReport} title={t('app.exportJson')}>
                <span className={styles.label}>{t('app.exportJson')}</span>
              </Button>
              <Button size="sm" variant="primary" icon={<FilePlus2 />} onClick={newAnalysis} title={t('app.newAnalysis')}>
                <span className={styles.label}>{t('app.newAnalysis')}</span>
              </Button>
              <span className={styles.divider} aria-hidden="true" />
            </>
          )}
          <LanguageSwitcher />
          <Button size="sm" variant="ghost" iconOnly icon={theme.resolved === 'dark' ? <Sun /> : <Moon />} onClick={theme.toggle}>
            {theme.resolved === 'dark' ? t('app.themeToLight') : t('app.themeToDark')}
          </Button>
          <GitHubLink />
        </div>
      </header>

      <div className={styles.content}>
        {phase === 'idle' && <UploadScreen onFile={start} />}
        {(phase === 'loading' || phase === 'analyzing') && <ProcessingScreen state={state} onCancel={newAnalysis} />}
        {phase === 'done' && report && file && <ReportScreen report={report} file={file} password={password} previewStream={previewStream} />}
        {phase === 'error' && (
          <div className={styles.error} role="alert">
            <EmptyState title={t('app.errorTitle')}>
              <p>{tm(state.error)}</p>
              <p style={{ marginTop: 'var(--space-4)' }}>
                <Button variant="primary" onClick={newAnalysis}>
                  {t('app.analyzeAnother')}
                </Button>
              </p>
            </EmptyState>
          </div>
        )}
      </div>

      <PasswordDialog open={state.password.required} retry={state.password.retry} onSubmit={submitPassword} />
    </>
  );
}
