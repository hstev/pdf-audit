import { Eye } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageError, type Message } from '@/core/model/message';
import { useMessage } from '@/i18n/useMessage';
import type { StreamPreview } from '@/core/model/progress';
import { formatBytes } from '@/lib/format';
import { Button, CodeBlock, Spinner } from '@/ui';
import { useReport } from '../ReportContext';

/** Carga bajo demanda el contenido decodificado de un flujo desde el worker. */
export function StreamPreviewPanel({ streamRef }: { streamRef: string }) {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { previewStream } = useReport();
  const [state, setState] = useState<{ loading: boolean; data: StreamPreview | null; error: Message | string | null }>({
    loading: false,
    data: null,
    error: null,
  });

  const load = async () => {
    setState({ loading: true, data: null, error: null });
    try {
      setState({ loading: false, data: await previewStream(streamRef), error: null });
    } catch (e) {
      setState({ loading: false, data: null, error: e instanceof MessageError ? e.detail : e instanceof Error ? e.message : String(e) });
    }
  };

  if (state.loading) return <Spinner label={t('objects.stream.decoding')} size={16} />;
  if (state.error) {
    return <span style={{ color: 'var(--danger)' }}>{typeof state.error === 'string' ? state.error : tm(state.error)}</span>;
  }
  if (!state.data) {
    return (
      <Button size="sm" icon={<Eye />} onClick={load}>
        {t('objects.stream.view')}
      </Button>
    );
  }
  const d = state.data;
  const label = [
    t(d.decoded ? 'objects.stream.decoded' : 'objects.stream.notDecoded'),
    t(d.isBinary ? 'objects.stream.binary' : 'objects.stream.text'),
    t('objects.stream.shown', { shown: formatBytes(d.shownBytes), total: formatBytes(d.totalBytes) }),
  ].join(' · ');
  return (
    <div style={{ display: 'grid', gap: 'var(--space-2)', width: '100%', minWidth: 0 }} onClick={(e) => e.stopPropagation()}>
      {d.error && <span className="muted">{tm(d.error)}</span>}
      <CodeBlock code={d.text} label={label} maxHeight={320} />
    </div>
  );
}
