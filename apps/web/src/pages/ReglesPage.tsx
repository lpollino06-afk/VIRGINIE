import { useDeferredValue, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Download, RotateCcw, Search, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { RuleView, Severity } from '@cfs/shared';
import { useRuleMutations, useRules } from '@/api/appHooks';
import { ApiError } from '@/api/client';
import { useCentre } from '@/features/centres/CentreProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SEVERITY_META } from '@/components/ui/SeverityBadge';
import { download, pickFiles } from '@/lib/download';
import { plural } from '@/lib/format';
import { cn } from '@/lib/cn';

type Level = Severity | 'off';
const LEVELS: { value: Level; label: string }[] = [
  { value: 'off', label: 'Désactivée' },
  { value: 'info', label: 'Info' },
  { value: 'alerte', label: 'Alerte' },
  { value: 'bloq', label: 'Bloquant' },
];
const levelOf = (r: RuleView): Level => (r.enabled ? r.severity : 'off');
const defaultLevel = (r: RuleView): Level => (r.defaultEnabled ? r.defaultSeverity : 'off');
const errText = (e: unknown): string => (e instanceof ApiError ? e.message : String(e));

/** Catalogue des règles (163 du legacy et règles propres à la refonte) : activation et gravité par centre, export / import de la configuration. */
export function ReglesPage() {
  const { data: rules, isPending } = useRules();
  const { current } = useCentre();
  const m = useRuleMutations();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('tout');
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const q = useDeferredValue(query.trim().toLowerCase());

  const categories = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rules ?? []) c.set(r.category, (c.get(r.category) ?? 0) + 1);
    return [...c];
  }, [rules]);

  const shown = useMemo(
    () =>
      (rules ?? []).filter(
        (r) =>
          (category === 'tout' || r.category === category) &&
          (!onlyCustom || r.customized) &&
          (!q || `${r.id} ${r.label} ${r.source}`.toLowerCase().includes(q)),
      ),
    [rules, category, onlyCustom, q],
  );
  const active = (rules ?? []).filter((r) => r.enabled).length;
  const custom = (rules ?? []).filter((r) => r.customized).length;

  const change = (r: RuleView, level: Level): void => {
    m.update.mutate(
      level === 'off' ? { id: r.id, enabled: false } : { id: r.id, enabled: true, severity: level },
      {
        onSuccess: () =>
          toast.success(`${r.id} : ${LEVELS.find((l) => l.value === level)!.label}`, { duration: 1800 }),
        onError: (e) => toast.error('Modification impossible', { description: errText(e) }),
      },
    );
  };

  const importConfig = async (): Promise<void> => {
    const [file] = await pickFiles('.json');
    if (!file) return;
    m.importConfig.mutate(file, {
      onSuccess: (r) =>
        toast.success(
          `Configuration importée : ${plural(r.applied, 'règle personnalisée', 'règles personnalisées')}`,
        ),
      onError: (e) => toast.error('Import impossible', { description: errText(e) }),
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Règles de contrôle"
        description={
          <>
            Configuration propre au centre affiché (<strong className="text-ink">{current?.name}</strong>) :
            chaque centre choisit ce qu’il contrôle et avec quelle gravité. Les changements s’appliquent au
            prochain contrôle (bouton « Relancer » de l’écran Contrôle).
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download('/api/rules/config')}>
              <Download className="size-4" aria-hidden /> Exporter
            </Button>
            <Button onClick={() => void importConfig()} disabled={m.importConfig.isPending}>
              <Upload className="size-4" aria-hidden /> Importer
            </Button>
            <Button onClick={() => setConfirmReset(true)} disabled={!custom}>
              <RotateCcw className="size-4" aria-hidden /> Valeurs par défaut
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative flex min-w-64 flex-1 items-center sm:max-w-sm">
          <span className="sr-only">Rechercher une règle</span>
          <Search className="pointer-events-none absolute left-3 size-4 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Code, libellé, référence…"
            className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-[15px] shadow-card"
          />
        </label>
        <select
          aria-label="Filtrer par catégorie"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface px-3 text-[14.5px] shadow-card"
        >
          <option value="tout">Toutes les catégories ({rules?.length ?? 0})</option>
          {categories.map(([c, n]) => (
            <option key={c} value={c}>
              {c} ({n})
            </option>
          ))}
        </select>
        <label className="flex cursor-pointer items-center gap-2 text-[14px] text-muted">
          <input
            type="checkbox"
            checked={onlyCustom}
            onChange={(e) => setOnlyCustom(e.target.checked)}
            className="size-4 accent-[var(--brand)]"
          />
          Seulement les règles modifiées
        </label>
        <span className="ml-auto text-[14px] text-muted">
          {plural(active, 'règle active', 'règles actives')} sur {rules?.length ?? 0} ·{' '}
          {plural(custom, 'modifiée', 'modifiées')}
        </span>
      </div>

      <Card className="overflow-hidden">
        {isPending ? (
          <Skeleton className="m-5 h-96" />
        ) : (
          <table className="w-full text-[14.5px]">
            <thead className="sticky top-0 z-10 bg-surface-2 text-left text-[13px] text-muted">
              <tr>
                <th className="w-20 px-4 py-2.5 font-semibold">Code</th>
                <th className="px-4 py-2.5 font-semibold">Règle et référence</th>
                <th className="hidden w-40 px-4 py-2.5 font-semibold lg:table-cell">Catégorie</th>
                <th className="w-64 px-4 py-2.5 font-semibold">Gravité</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => {
                const lvl = levelOf(r);
                const def = defaultLevel(r);
                return (
                  <motion.tr
                    key={r.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: Math.min(i, 30) * 0.008 }}
                    className={cn('border-t border-line align-top', !r.enabled && 'text-muted')}
                  >
                    <td className="px-4 py-3 font-semibold tabular">{r.id}</td>
                    <td className="px-4 py-3">
                      <div className={cn('font-medium', r.enabled && 'text-ink')}>
                        {r.label}
                        {r.origin === 'refonte' && (
                          <span
                            className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 align-middle text-[12px] font-medium text-brand"
                            title="Règle ajoutée par la refonte (absente de la version 1.6), à ajuster"
                          >
                            Nouveau
                          </span>
                        )}
                      </div>
                      <div className="text-[13px] text-muted">{r.source}</div>
                      {r.needs.length > 0 && (
                        <div className="mt-0.5 text-[12px] text-muted">
                          Colonnes nécessaires : {r.needs.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-[13.5px] lg:table-cell">{r.category}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        {lvl !== 'off' ? (
                          (() => {
                            const Icon = SEVERITY_META[lvl].icon;
                            return (
                              <Icon className={cn('size-4 shrink-0', SEVERITY_META[lvl].text)} aria-hidden />
                            );
                          })()
                        ) : (
                          <span
                            className="size-4 shrink-0 rounded-full border-2 border-line-strong"
                            aria-hidden
                          />
                        )}
                        <select
                          aria-label={`Gravité de la règle ${r.id}`}
                          value={lvl}
                          onChange={(e) => change(r, e.target.value as Level)}
                          className={cn(
                            'h-9 w-full rounded-lg border bg-surface px-2 text-[14px]',
                            r.customized ? 'border-brand font-semibold text-brand' : 'border-line',
                          )}
                        >
                          {LEVELS.map((l) => (
                            <option key={l.value} value={l.value}>
                              {l.label}
                              {l.value === def ? ' (défaut)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-muted">
                    Aucune règle ne correspond à la recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Card>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Rétablir les valeurs par défaut ?"
        confirmLabel="Rétablir"
        danger={false}
        busy={m.reset.isPending}
        onConfirm={() =>
          m.reset.mutate(undefined, {
            onSuccess: () => toast.success('Règles rétablies aux valeurs par défaut'),
            onError: (e) => toast.error('Impossible', { description: errText(e) }),
            onSettled: () => setConfirmReset(false),
          })
        }
      >
        <p>
          Les {plural(custom, 'règle modifiée', 'règles modifiées')} reprennent leur activation et leur
          gravité d’origine.
        </p>
        <p>Astuce : exportez d’abord la configuration pour pouvoir la réimporter.</p>
      </ConfirmDialog>
    </>
  );
}
