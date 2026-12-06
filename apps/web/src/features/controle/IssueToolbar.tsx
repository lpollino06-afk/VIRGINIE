import { motion } from 'motion/react';
import { Search } from 'lucide-react';
import { SEVERITY_META } from '@/components/ui/SeverityBadge';
import { cn } from '@/lib/cn';
import type { GroupBy, Severity } from './types';

export interface Filters {
  severity: Severity | 'tout';
  category: string | 'tout';
  practitioner: string | 'tout';
  query: string;
  groupBy: GroupBy;
  showConform: boolean;
  /** Masquer les points déjà marqués « corrigé » ou « justifié ». */
  hideDone: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  severity: 'tout',
  category: 'tout',
  practitioner: 'tout',
  query: '',
  groupBy: 'patient',
  showConform: false,
  hideDone: false,
};

function Chip({
  pressed,
  onClick,
  children,
  layoutGroup,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
  layoutGroup: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'relative h-9 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap transition-colors',
        pressed ? 'text-brand-ink' : 'text-ink hover:bg-surface-2',
      )}
    >
      {pressed && (
        <motion.span
          layoutId={`chip-${layoutGroup}`}
          className="absolute inset-0 rounded-full bg-brand shadow-card"
          transition={{ type: 'spring', stiffness: 500, damping: 38 }}
        />
      )}
      <span className="relative inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
}

/** Filtres : gravité, catégorie, praticien, recherche, regroupement, suivi. */
export function IssueToolbar({
  filters,
  onChange,
  counts,
  categories,
  practitioners,
  searchRef,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  counts: Record<Severity, number>;
  categories: { name: string; count: number }[];
  practitioners: string[];
  searchRef?: React.Ref<HTMLInputElement>;
}) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]): void => onChange({ ...filters, [k]: v });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-card"
          role="group"
          aria-label="Filtrer par gravité"
        >
          <Chip
            layoutGroup="sev"
            pressed={filters.severity === 'tout'}
            onClick={() => set('severity', 'tout')}
          >
            Toutes gravités
          </Chip>
          {(['bloq', 'alerte', 'info'] as const).map((s) => {
            const Icon = SEVERITY_META[s].icon;
            return (
              <Chip
                key={s}
                layoutGroup="sev"
                pressed={filters.severity === s}
                onClick={() => set('severity', s)}
              >
                <Icon
                  className={cn('size-4', filters.severity === s ? '' : SEVERITY_META[s].text)}
                  aria-hidden
                />
                {SEVERITY_META[s].label}
                <span className="tabular opacity-70">{counts[s]}</span>
              </Chip>
            );
          })}
        </div>

        <label className="relative ml-auto flex min-w-64 flex-1 items-center sm:max-w-sm">
          <span className="sr-only">Rechercher dans les points</span>
          <Search className="pointer-events-none absolute left-3 size-4 text-muted" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={filters.query}
            onChange={(e) => set('query', e.target.value)}
            placeholder="Patient, dossier, code, règle…"
            className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-[15px] shadow-card placeholder:text-muted/80"
          />
        </label>

        {practitioners.length > 1 && (
          <select
            aria-label="Filtrer par praticien"
            value={filters.practitioner}
            onChange={(e) => set('practitioner', e.target.value)}
            className="h-10 max-w-56 rounded-lg border border-line bg-surface px-3 text-[14.5px] shadow-card"
          >
            <option value="tout">Tous les praticiens</option>
            {practitioners.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}

        <div
          className="flex items-center gap-1 rounded-lg border border-line bg-surface p-1 shadow-card"
          role="group"
          aria-label="Regrouper par"
        >
          {(['patient', 'facture'] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={filters.groupBy === g}
              onClick={() => set('groupBy', g)}
              className={cn(
                'h-8 rounded-md px-3 text-[14px] font-medium transition-colors',
                filters.groupBy === g ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink',
              )}
            >
              Par {g}
            </button>
          ))}
        </div>
      </div>

      <div
        className="scroll-thin -mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1"
        role="group"
        aria-label="Filtrer par catégorie"
      >
        <Chip layoutGroup="cat" pressed={filters.category === 'tout'} onClick={() => set('category', 'tout')}>
          Tous contrôles
        </Chip>
        {categories.map((c) => (
          <Chip
            key={c.name}
            layoutGroup="cat"
            pressed={filters.category === c.name}
            onClick={() => set('category', c.name)}
          >
            {c.name}
            <span className="tabular opacity-70">{c.count}</span>
          </Chip>
        ))}
        <span className="ml-auto flex shrink-0 items-center gap-4 pl-4">
          <label className="flex cursor-pointer items-center gap-2 text-[14px] text-muted">
            <input
              type="checkbox"
              checked={filters.hideDone}
              onChange={(e) => set('hideDone', e.target.checked)}
              className="size-4 accent-[var(--brand)]"
            />
            Masquer les points corrigés ou justifiés
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[14px] text-muted">
            <input
              type="checkbox"
              checked={filters.showConform}
              onChange={(e) => set('showConform', e.target.checked)}
              className="size-4 accent-[var(--brand)]"
            />
            Afficher les séances conformes
          </label>
        </span>
      </div>
    </div>
  );
}
