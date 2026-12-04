import { CircleSlash } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMessage } from '@/i18n/useMessage';
import { EmptyState } from '@/ui';
import { useReport } from '../ReportContext';

/** Mensaje para secciones que no se pudieron generar. */
export function Unavailable({ stepId, what }: { stepId: string; what: string }) {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report } = useReport();
  const step = report.steps.find((s) => s.id === stepId);
  return (
    <EmptyState icon={<CircleSlash />} title={t('unavailable.title', { what })}>
      {step?.error ? tm(step.error) : t('unavailable.fallback')}
    </EmptyState>
  );
}
