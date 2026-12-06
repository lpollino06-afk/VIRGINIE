import { motion } from 'motion/react';
import { Check, type LucideIcon } from 'lucide-react';
import { Card } from './Card';

/**
 * Écran pas encore construit : explique ce qu'il contiendra et à quelle phase.
 * (Jamais de page blanche.)
 */
export function ComingSoon({
  icon: Icon,
  phase,
  intro,
  features,
}: {
  icon: LucideIcon;
  phase: string;
  intro: string;
  features: string[];
}) {
  return (
    <Card className="overflow-hidden">
      <div className="grid gap-8 p-8 md:grid-cols-[auto_1fr] md:p-10">
        <motion.div
          initial={{ scale: 0.8, opacity: 0, rotate: -6 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className="grid size-20 place-items-center rounded-2xl bg-surface-2 text-ink"
        >
          <Icon className="size-9" strokeWidth={1.6} aria-hidden />
        </motion.div>
        <div>
          <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-3 py-1 text-[13px] font-medium text-muted">
            Prévu en {phase}
          </span>
          <p className="mt-4 max-w-2xl text-[17px]">{intro}</p>
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {features.map((f, i) => (
              <motion.li
                key={f}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 + i * 0.05 }}
                className="flex items-start gap-2.5 text-[15px]"
              >
                <Check className="mt-0.5 size-4 shrink-0 text-ok" strokeWidth={2.6} aria-hidden />
                <span>{f}</span>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
