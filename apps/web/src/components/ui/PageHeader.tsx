import type { ReactNode } from 'react';
import { motion } from 'motion/react';

/** En-tête d'écran : surtitre, titre, description et actions. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? (
          <span className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold tracking-wider text-brand uppercase">
            <span className="h-[3px] w-5 rounded-full bg-brand" aria-hidden />
            {eyebrow}
          </span>
        ) : null}
        <motion.h1
          key={typeof title === 'string' ? title : undefined}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="text-[clamp(26px,2.6vw,34px)]"
        >
          {title}
        </motion.h1>
        {description ? <p className="mt-2 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
