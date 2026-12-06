import { motion } from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';

export const CONTROL_STEPS = [
  'Lecture du fichier',
  'Reconnaissance des colonnes',
  'Application des règles',
  'Comparaison avec l’historique des patients',
] as const;

/** Contrôle en cours : barre de progression, étapes et squelettes des résultats. */
export function ControlProgress({ fileName, progress }: { fileName: string; progress: number }) {
  const stepIndex = Math.min(CONTROL_STEPS.length - 1, Math.floor((progress / 100) * CONTROL_STEPS.length));
  return (
    <div className="space-y-6" aria-busy="true">
      <Card className="p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className="text-[13px] font-semibold tracking-wide text-muted uppercase">
              Contrôle en cours
            </div>
            <div className="mt-1 font-display text-2xl">{fileName}</div>
          </div>
          <div className="tabular text-[15px] text-muted" aria-live="polite">
            {Math.round(progress)} %
          </div>
        </div>
        <div
          className="mt-5 h-2 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Avancement du contrôle"
        >
          <motion.div
            className="h-full rounded-full bg-brand"
            animate={{ width: `${progress}%` }}
            transition={{ ease: 'easeOut', duration: 0.25 }}
          />
        </div>
        <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {CONTROL_STEPS.map((s, i) => {
            const done = i < stepIndex;
            const current = i === stepIndex;
            return (
              <li
                key={s}
                className={cn(
                  'flex items-center gap-2 text-[14px]',
                  done ? 'text-ink' : current ? 'text-ink font-medium' : 'text-muted',
                )}
              >
                {done ? (
                  <Check className="size-4 text-ok" strokeWidth={2.6} aria-hidden />
                ) : current ? (
                  <Loader2 className="size-4 animate-spin text-brand" aria-hidden />
                ) : (
                  <span className="size-4 rounded-full border border-line-strong" aria-hidden />
                )}
                {s}
              </li>
            );
          })}
        </ol>
      </Card>
      <Skeleton className="h-[188px] rounded-2xl" />
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
