import { CircleAlert, CircleCheck, Info, OctagonX } from 'lucide-react';
import { cn } from '@/lib/cn';

export type SeverityKey = 'bloq' | 'alerte' | 'info' | 'ok';

/** Gravités : couleur + icône + libellé (jamais la couleur seule). */
export const SEVERITY_META: Record<
  SeverityKey,
  { label: string; icon: typeof Info; text: string; soft: string; ring: string }
> = {
  bloq: {
    label: 'Bloquant',
    icon: OctagonX,
    text: 'text-bloq',
    soft: 'bg-bloq-soft',
    ring: 'border-bloq/40',
  },
  alerte: {
    label: 'Alerte',
    icon: CircleAlert,
    text: 'text-alerte',
    soft: 'bg-alerte-soft',
    ring: 'border-alerte/40',
  },
  info: { label: 'Info', icon: Info, text: 'text-info', soft: 'bg-info-soft', ring: 'border-info/40' },
  ok: { label: 'Conforme', icon: CircleCheck, text: 'text-ok', soft: 'bg-ok-soft', ring: 'border-ok/40' },
};

export function SeverityBadge({
  severity,
  className,
  compact,
}: {
  severity: SeverityKey;
  className?: string;
  compact?: boolean;
}) {
  const m = SEVERITY_META[severity];
  const Icon = m.icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[13px] font-semibold',
        m.text,
        m.soft,
        m.ring,
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={2.4} />
      {compact ? <span className="sr-only">{m.label}</span> : m.label}
    </span>
  );
}
