import { cn } from '@/lib/cn';

/** Bloc de chargement animé (plutôt qu'un sablier). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'relative overflow-hidden rounded-md bg-surface-2',
        'after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.4s_infinite]',
        'after:bg-gradient-to-r after:from-transparent after:via-surface-3/70 after:to-transparent',
        className,
      )}
    />
  );
}
