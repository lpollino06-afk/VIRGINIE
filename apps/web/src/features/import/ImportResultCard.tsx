import { motion } from 'motion/react';
import {
  AlertTriangle,
  CalendarRange,
  FileText,
  History,
  OctagonX,
  Receipt,
  Stethoscope,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ImportSummary } from '@cfs/shared';
import { formatDateTime, formatInt, formatIsoDate, plural } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Avertissements lisibles sur l'import (colonnes manquantes, dates illisibles, fichier déjà importé). */
export function ImportWarnings({ s, compact }: { s: ImportSummary; compact?: boolean }) {
  const label = (key: string) => s.fields.find((f) => f.key === key)?.label.split(' (')[0] ?? key;
  const items: { tone: 'bloq' | 'alerte' | 'info'; icon: LucideIcon; text: string }[] = [];
  for (const k of s.missingRequired) {
    items.push({
      tone: 'bloq',
      icon: OctagonX,
      text: `Colonne « ${label(k)} » introuvable dans le fichier : elle est indispensable au contrôle. Choisissez-la dans « Données importées ».`,
    });
  }
  if (s.stats.invalidDates) {
    items.push({
      tone: 'alerte',
      icon: AlertTriangle,
      text: `${plural(s.stats.invalidDates, 'ligne')} sans date des soins lisible (format attendu JJ/MM/AAAA).`,
    });
  }
  if (s.previouslyImportedAt) {
    items.push({
      tone: 'info',
      icon: History,
      text: `Ce fichier a déjà été importé le ${formatDateTime(s.previouslyImportedAt)}.`,
    });
  }
  if (!items.length) return null;
  const tones = {
    bloq: 'border-bloq/30 bg-bloq-soft text-bloq',
    alerte: 'border-alerte/30 bg-alerte-soft text-alerte',
    info: 'border-info/25 bg-info-soft text-info',
  };
  return (
    <ul className={cn('space-y-2', compact && 'space-y-1.5')}>
      {items.map((it) => (
        <li
          key={it.text}
          role={it.tone === 'bloq' ? 'alert' : undefined}
          className={cn(
            'flex items-start gap-2.5 rounded-lg border px-4 py-2.5 text-[14.5px]',
            tones[it.tone],
          )}
        >
          <it.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{it.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Chiffres clés d'un import. */
export function ImportStats({ s }: { s: ImportSummary }) {
  const period =
    s.stats.periodStart && s.stats.periodEnd
      ? s.stats.periodStart === s.stats.periodEnd
        ? formatIsoDate(s.stats.periodStart)
        : `${formatIsoDate(s.stats.periodStart)} → ${formatIsoDate(s.stats.periodEnd)}`
      : '—';
  const stats: { icon: LucideIcon; label: string; value: string; hint?: string }[] = [
    {
      icon: FileText,
      label: 'Lignes',
      value: formatInt(s.rowCount),
      hint: `${formatInt(s.stats.ccam)} CCAM · ${formatInt(s.stats.ngap)} NGAP`,
    },
    { icon: Users, label: 'Patients', value: formatInt(s.stats.patients) },
    {
      icon: Receipt,
      label: 'Factures',
      // Sans colonne « N° facture », le nombre de factures est inconnu (et non nul).
      value: s.fields.find((f) => f.key === 'numFact')?.header ? formatInt(s.stats.invoices) : '—',
      hint: !s.fields.find((f) => f.key === 'numFact')?.header
        ? 'colonne absente'
        : s.stats.avoirs
          ? plural(s.stats.avoirs, 'ligne') + ' d’avoir'
          : undefined,
    },
    { icon: Stethoscope, label: 'Praticiens', value: formatInt(s.stats.practitioners) },
    { icon: CalendarRange, label: 'Période des soins', value: period },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 xl:grid-cols-5">
      {stats.map((x, i) => (
        <motion.div
          key={x.label}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 * i }}
          className="flex items-start gap-3"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
            <x.icon className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0">
            <dt className="text-[13px] text-muted">{x.label}</dt>
            <dd className="font-display text-[20px] leading-tight font-bold tabular">{x.value}</dd>
            {x.hint && <dd className="text-[12.5px] text-muted">{x.hint}</dd>}
          </div>
        </motion.div>
      ))}
    </dl>
  );
}
