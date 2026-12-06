import { motion } from 'motion/react';
import { Banknote, CircleAlert, CircleCheck, FileText, OctagonX, type LucideIcon } from 'lucide-react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Tooltip } from '@/components/ui/Tooltip';
import { formatEuros, formatInt, formatPercent, plural } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface Kpis {
  actes: number;
  neutralized: number;
  blockingLines: number;
  /** Lignes avec au moins une alerte et aucun point bloquant. */
  alertLines: number;
  alerts: number;
  infos: number;
  conformPct: number;
  blockedAmount: number;
  totalAmount: number;
}

export type Verdict = 'bloq' | 'alerte' | 'ok' | 'incomplet';

const VERDICT: Record<Verdict, { label: string; sentence: string; icon: LucideIcon; tone: string }> = {
  bloq: {
    label: 'À corriger',
    sentence: 'Des lignes bloquent la télétransmission.',
    icon: OctagonX,
    tone: 'bg-bloq-soft text-bloq',
  },
  alerte: {
    label: 'À vérifier',
    sentence: 'Aucun blocage, des alertes restent à vérifier.',
    icon: CircleAlert,
    tone: 'bg-alerte-soft text-alerte',
  },
  ok: {
    label: 'Prête à télétransmettre',
    sentence: 'Aucune anomalie bloquante ni alerte.',
    icon: CircleCheck,
    tone: 'bg-ok-soft text-ok',
  },
  // Une colonne indispensable manque : jamais « conforme », le résultat n'est que partiel.
  incomplet: {
    label: 'Contrôle incomplet',
    sentence: 'Des colonnes indispensables manquent : le résultat est partiel.',
    icon: CircleAlert,
    tone: 'bg-alerte-soft text-alerte',
  },
};

/**
 * Barre segmentée fine (une totalité découpée en parts) : 8 px, extrémités arrondies,
 * 2 px d'écart couleur fond entre les parts, aucun texte dans la barre — la légende
 * en dessous porte les noms et les nombres (la couleur n'est jamais seule).
 */
function SegmentedBar({ parts }: { parts: { key: string; label: string; value: number; mark: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const visible = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div
        className={cn(
          'flex h-2 w-full gap-[2px] overflow-hidden rounded-full',
          !visible.length && 'bg-surface-2',
        )}
        role="img"
        aria-label={`Répartition des lignes : ${parts.map((p) => `${p.label} ${p.value}`).join(', ')}`}
      >
        {visible.map((p, i) => (
          <Tooltip
            key={p.key}
            content={`${p.label} : ${plural(p.value, 'ligne')} (${formatPercent((100 * p.value) / total)})`}
          >
            <motion.div
              className={cn('h-full first:rounded-l-full last:rounded-r-full', p.mark)}
              initial={{ width: 0 }}
              animate={{ width: `${(100 * p.value) / total}%` }}
              transition={{ delay: 0.15 + i * 0.08, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            />
          </Tooltip>
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13.5px]">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className={cn('size-2.5 rounded-full', p.mark)} aria-hidden />
            <span className="text-muted">{p.label}</span>
            <span className="tabular font-semibold">{formatInt(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Stat {
  label: string;
  value: number;
  format: (v: number) => string;
  hint: string;
  icon: LucideIcon;
  badge: string;
}

/** Synthèse du contrôle : statut, répartition des lignes et indicateurs clés. */
export function SummaryPanel({ k, verdict }: { k: Kpis; verdict: Verdict }) {
  const v = VERDICT[verdict];
  const VIcon = v.icon;
  const conformLines = Math.max(0, k.actes - k.blockingLines - k.alertLines);

  const stats: Stat[] = [
    {
      label: 'Actes contrôlés',
      value: k.actes,
      format: formatInt,
      hint: k.neutralized ? `${k.neutralized} lignes facture/avoir neutralisées` : 'aucun avoir neutralisé',
      icon: FileText,
      badge: 'bg-brand-soft text-brand',
    },
    {
      label: 'Lignes bloquantes',
      value: k.blockingLines,
      format: formatInt,
      hint: 'à corriger avant envoi',
      icon: OctagonX,
      badge: 'bg-bloq-soft text-bloq',
    },
    {
      label: 'Alertes',
      value: k.alerts,
      format: formatInt,
      hint: `${plural(k.infos, 'information')} en plus`,
      icon: CircleAlert,
      badge: 'bg-alerte-soft text-alerte',
    },
    {
      label: 'Montant bloqué',
      value: k.blockedAmount,
      format: formatEuros,
      hint: `sur ${formatEuros(k.totalAmount)} facturés`,
      icon: Banknote,
      badge: 'bg-bloq-soft text-bloq',
    },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]"
      aria-label="Synthèse du contrôle"
    >
      {/* Statut et répartition des lignes */}
      <div className="flex flex-col justify-between gap-5 border-line p-6 max-lg:border-b lg:border-r">
        <div className="flex items-start gap-4">
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.1 }}
            className={cn('grid size-12 shrink-0 place-items-center rounded-xl', v.tone)}
          >
            <VIcon className="size-6" strokeWidth={2.2} aria-hidden />
          </motion.div>
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-muted">Statut du contrôle</div>
            <div className="font-display text-[22px] leading-tight font-bold">{v.label}</div>
            <div className="mt-0.5 text-[14px] text-muted">
              {v.sentence}{' '}
              <span className="tabular font-semibold text-ink">{formatPercent(k.conformPct)}</span> des lignes
              sans point bloquant.
            </div>
          </div>
        </div>
        <SegmentedBar
          parts={[
            { key: 'bloq', label: 'Bloquantes', value: k.blockingLines, mark: 'bg-bloq-mark' },
            { key: 'alerte', label: 'À vérifier', value: k.alertLines, mark: 'bg-alerte-mark' },
            { key: 'ok', label: 'Conformes', value: conformLines, mark: 'bg-ok-mark' },
          ]}
        />
      </div>

      {/* Indicateurs clés */}
      <div className="grid grid-cols-2 2xl:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 + i * 0.06, duration: 0.3 }}
            className={cn(
              'flex min-w-0 items-start gap-4 border-line px-6 py-5',
              i % 2 === 1 && 'border-l',
              i >= 2 && 'max-2xl:border-t',
              i === 2 && '2xl:border-l',
            )}
          >
            <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', s.badge)}>
              <s.icon className="size-5" strokeWidth={2.2} aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-muted">{s.label}</div>
              <div className="mt-1 font-display text-[28px] leading-none font-bold tracking-tight">
                <AnimatedNumber value={s.value} format={s.format} />
              </div>
              <div className="mt-1.5 truncate text-[13px] text-muted">{s.hint}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.section>
  );
}
