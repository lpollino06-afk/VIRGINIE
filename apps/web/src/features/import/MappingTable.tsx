import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CircleCheck, CircleDashed, Hand, RotateCcw, Star } from 'lucide-react';
import { toast } from 'sonner';
import type { ImportField, ImportSummary } from '@cfs/shared';
import { useSaveMapping } from '@/api/importHooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';

const AUTO = '__auto';
const NONE = '__none';
type Filter = 'toutes' | 'reconnues' | 'absentes';

function State({ f }: { f: ImportField }) {
  if (f.manual && f.header)
    return (
      <span className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-brand">
        <Hand className="size-4" aria-hidden /> Choisie
      </span>
    );
  if (f.header)
    return (
      <span className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ok">
        <CircleCheck className="size-4" aria-hidden /> Reconnue
      </span>
    );
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[13.5px] font-medium',
        f.required ? 'text-bloq' : 'text-muted',
      )}
    >
      <CircleDashed className="size-4" aria-hidden /> {f.manual ? 'Non utilisée' : 'Absente'}
    </span>
  );
}

/**
 * Correspondance des champs du contrôle avec les colonnes du fichier.
 * Une correction est enregistrée pour le profil (Veasy, autre logiciel) et resservira aux prochains imports.
 */
export function MappingTable({ s }: { s: ImportSummary }) {
  const save = useSaveMapping();
  const [filter, setFilter] = useState<Filter>('toutes');

  const overrides = useMemo(
    () =>
      Object.fromEntries(s.fields.filter((f) => f.manual).map((f) => [f.key, f.header])) as Record<
        string,
        string | null
      >,
    [s.fields],
  );

  const change = (key: string, value: string): void => {
    const next = { ...overrides };
    if (value === AUTO) delete next[key];
    else next[key] = value === NONE ? null : value;
    save.mutate(
      { profile: s.profile, overrides: next },
      {
        onSuccess: () =>
          toast.success('Correspondance enregistrée', {
            description: `Profil ${s.profileLabel} : elle servira aux prochains imports.`,
          }),
        onError: (e) =>
          toast.error('Enregistrement impossible', {
            description: e instanceof ApiError ? e.message : String(e),
          }),
      },
    );
  };

  const reset = (): void => {
    save.mutate(
      { profile: s.profile, overrides: {} },
      { onSuccess: () => toast.success('Reconnaissance automatique rétablie') },
    );
  };

  const fields = s.fields.filter((f) =>
    filter === 'reconnues' ? f.header : filter === 'absentes' ? !f.header : true,
  );
  const found = s.fields.filter((f) => f.header).length;
  const manualCount = Object.keys(overrides).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 rounded-lg border border-line bg-surface p-1 shadow-card"
          role="group"
          aria-label="Filtrer les champs"
        >
          {(
            [
              ['toutes', `Tous les champs (${s.fields.length})`],
              ['reconnues', `Trouvés (${found})`],
              ['absentes', `Absents (${s.fields.length - found})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={cn(
                'h-8 rounded-md px-3 text-[14px] font-medium transition-colors',
                filter === k ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={reset} disabled={!manualCount || save.isPending}>
          <RotateCcw className="size-4" aria-hidden /> Rétablir la reconnaissance automatique
          {manualCount ? ` (${manualCount})` : ''}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        <table className="w-full text-[15px]">
          <thead className="bg-surface-2 text-left text-[13px] text-muted">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Champ du contrôle</th>
              <th className="px-4 py-2.5 font-semibold">Colonne du fichier</th>
              <th className="px-4 py-2.5 font-semibold">État</th>
              <th className="px-4 py-2.5 font-semibold">Contrôles qui en dépendent</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((f, i) => (
              <motion.tr
                key={f.key}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: Math.min(i, 20) * 0.012 }}
                className={cn('border-t border-line', !f.header && f.required && 'bg-bloq-soft/50')}
              >
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    {f.label}
                    {f.required && (
                      <Tooltip content="Indispensable au contrôle">
                        <Star className="size-3.5 fill-current text-bloq" aria-label="indispensable" />
                      </Tooltip>
                    )}
                  </span>
                </td>
                <td className="px-4 py-2">
                  <select
                    aria-label={`Colonne pour « ${f.label} »`}
                    value={f.manual ? (f.header ?? NONE) : AUTO}
                    onChange={(e) => change(f.key, e.target.value)}
                    disabled={save.isPending}
                    className="h-10 w-full max-w-xs rounded-lg border border-line bg-surface px-2.5 text-[14.5px]"
                  >
                    <option value={AUTO}>
                      {!f.manual && f.header ? `${f.header} (auto)` : '— non trouvée —'}
                    </option>
                    {s.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                    <option value={NONE}>Ne pas utiliser</option>
                  </select>
                </td>
                <td className="px-4 py-2.5">
                  <State f={f} />
                </td>
                <td className="px-4 py-2.5">
                  {f.rules.length ? (
                    <span className={cn('text-[13.5px]', f.header ? 'text-muted' : 'text-ink')}>
                      {f.rules.join(', ')}
                      {!f.header && <span className="text-muted"> — moins précis ou non évalués</span>}
                    </span>
                  ) : (
                    <span className="text-[13.5px] text-muted">—</span>
                  )}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      {s.unmappedHeaders.length > 0 && (
        <div className="rounded-xl border border-line bg-surface p-4 text-[14.5px] shadow-card">
          <div className="mb-2 font-semibold">
            Colonnes du fichier non utilisées ({s.unmappedHeaders.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {s.unmappedHeaders.map((h) => (
              <span key={h} className="rounded-md border border-line bg-surface-2 px-2 py-0.5 text-[13.5px]">
                {h}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
