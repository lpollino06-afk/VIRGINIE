import { forwardRef } from 'react';
import { ChevronDown, FileUp, Search } from 'lucide-react';
import { useCentre } from '@/features/centres/CentreProvider';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { ThemeMenu } from './ThemeMenu';

/**
 * Barre supérieure : centre affiché (sélecteur s'il y en a plusieurs), recherche globale (/),
 * import (Ctrl+O), thème.
 */
export const Topbar = forwardRef<HTMLInputElement, { onImport: () => void }>(function Topbar(
  { onImport },
  searchRef,
) {
  const { centres, current, switchTo } = useCentre();
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-4 px-8">
        <div className="min-w-0 shrink">
          {centres.length > 1 ? (
            <label className="block">
              <span className="block text-[12px] font-semibold tracking-wide text-muted uppercase">
                Centre affiché
              </span>
              <span className="relative mt-0.5 flex items-center">
                <select
                  value={current?.id ?? ''}
                  onChange={(e) => void switchTo(Number(e.target.value))}
                  className="h-8 max-w-[260px] cursor-pointer appearance-none truncate rounded-md border border-transparent bg-transparent pr-7 pl-1 -ml-1 text-[15px] font-medium hover:border-line focus:border-line-strong"
                >
                  {centres.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-1.5 size-4 text-muted"
                  aria-hidden
                />
              </span>
            </label>
          ) : (
            <div className="hidden lg:block">
              <div className="text-[12px] font-semibold tracking-wide text-muted uppercase">Centre</div>
              <div className="truncate text-[15px] font-medium">{current?.name ?? 'Mon centre'}</div>
            </div>
          )}
        </div>

        <label className="relative ml-auto flex w-full max-w-md items-center">
          <span className="sr-only">Rechercher un patient, une facture ou un code</span>
          <Search className="pointer-events-none absolute left-3.5 size-[18px] text-muted" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            placeholder="Rechercher un patient, une facture, un code…"
            className="h-11 w-full rounded-lg border border-line bg-surface pr-12 pl-10 text-[15px] shadow-card placeholder:text-muted/80 focus:border-line-strong"
          />
          <Kbd className="pointer-events-none absolute right-3">/</Kbd>
        </label>

        <Button variant="primary" onClick={onImport} aria-keyshortcuts="Control+O">
          <FileUp className="size-[18px]" aria-hidden />
          Importer l’export
          <Kbd className="ml-1 border-white/30 bg-white/15 text-brand-ink/90 dark:border-black/20 dark:bg-black/10">
            Ctrl O
          </Kbd>
        </Button>
        <ThemeMenu />
      </div>
    </div>
  );
});
