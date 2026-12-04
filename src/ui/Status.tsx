import { CircleAlert, CircleCheck, CircleHelp, CircleX, Info, TriangleAlert, OctagonAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CheckStatus, Severity } from '@/core/model/report';
import { Badge, type Tone } from './Badge';

const STATUS: Record<CheckStatus, { tone: Tone; Icon: typeof CircleCheck }> = {
  pass: { tone: 'success', Icon: CircleCheck },
  warn: { tone: 'warning', Icon: TriangleAlert },
  fail: { tone: 'danger', Icon: CircleX },
  unknown: { tone: 'neutral', Icon: CircleHelp },
};

const SEVERITY: Record<Severity, { tone: Tone; Icon: typeof CircleCheck }> = {
  high: { tone: 'danger', Icon: OctagonAlert },
  medium: { tone: 'warning', Icon: TriangleAlert },
  low: { tone: 'info', Icon: CircleAlert },
  info: { tone: 'neutral', Icon: Info },
};

export function StatusBadge({ status, label }: { status: CheckStatus; label?: string }) {
  const { t } = useTranslation();
  const { tone, Icon } = STATUS[status];
  return (
    <Badge tone={tone} icon={<Icon />}>
      {label ?? t(`checkStatus.${status}`)}
    </Badge>
  );
}

export function StatusIcon({ status, size = 18 }: { status: CheckStatus; size?: number }) {
  const { t } = useTranslation();
  const { Icon } = STATUS[status];
  const label = t(`checkStatus.${status}`);
  const color = { pass: 'var(--success)', warn: 'var(--warning)', fail: 'var(--danger)', unknown: 'var(--text-subtle)' }[status];
  return <Icon width={size} height={size} color={color} aria-label={label} role="img" style={{ flexShrink: 0 }} />;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { t } = useTranslation();
  const { tone, Icon } = SEVERITY[severity];
  return (
    <Badge tone={tone} icon={<Icon />}>
      {t(`severity.${severity}`)}
    </Badge>
  );
}

export const severityTone = (severity: Severity): Tone => SEVERITY[severity].tone;
