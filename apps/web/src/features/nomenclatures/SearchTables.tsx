import { Fragment, useDeferredValue, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Search } from 'lucide-react';
import { useCcamSearch, useNgapSearch } from '@/api/refHooks';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatEuros, formatInt } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Types d'actes CCAM (champ du legacy) : utilisés par les règles d'imagerie. */
const ACT_TYPES: Record<string, string> = {
  E: 'Échographie',
  S: 'Scanographie',
  I: 'IRM',
  R: 'Radiologie',
  N: 'Endoscopie',
  L: 'Médecine nucléaire',
  V: 'Radiologie vasculaire',
  P: 'Anatomopathologie',
  M: 'Électromyographie',
  T: 'Radiothérapie',
};

function Badge({
  tone,
  children,
}: {
  tone: 'bloq' | 'alerte' | 'info' | 'brand';
  children: React.ReactNode;
}) {
  const tones = {
    bloq: 'border-bloq/30 bg-bloq-soft text-bloq',
    alerte: 'border-alerte/30 bg-alerte-soft text-alerte',
    info: 'border-info/25 bg-info-soft text-info',
    brand: 'border-brand/25 bg-brand-soft text-brand',
  };
  return (
    <span
      className={cn(
        'inline-flex rounded-md border px-1.5 py-0.5 text-[12px] font-semibold whitespace-nowrap',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative flex w-full max-w-xl items-center">
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3.5 size-[18px] text-muted" aria-hidden />
      <input
        type="search"
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-lg border border-line bg-surface pr-3 pl-10 text-[15px] shadow-card"
      />
    </label>
  );
}

const Count = ({ shown, total }: { shown: number; total: number }) => (
  <p className="text-[14px] text-muted">
    {total > shown
      ? `${formatInt(shown)} premiers résultats sur ${formatInt(total)} : précisez la recherche.`
      : `${formatInt(total)} résultat${total > 1 ? 's' : ''}`}
  </p>
);

export function CcamSearch() {
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const { data, isPending } = useCcamSearch(dq);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Code ou mots du libellé (ex. HBJD001, détartrage, couronne zircone)"
        />
        {data && <Count shown={data.items.length} total={data.total} />}
      </div>
      {isPending ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full text-[15px]">
            <thead className="bg-surface-2 text-left text-[13px] text-muted">
              <tr>
                <th className="w-8" />
                <th className="px-3 py-2.5 font-semibold">Code</th>
                <th className="px-3 py-2.5 font-semibold">Libellé</th>
                <th className="px-3 py-2.5 text-right font-semibold">Tarif</th>
                <th className="px-3 py-2.5 font-semibold">Particularités</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((c) => {
                const isOpen = open === c.code;
                return (
                  <Fragment key={c.code}>
                    <tr
                      className="cursor-pointer border-t border-line hover:bg-surface-2"
                      onClick={() => setOpen(isOpen ? null : c.code)}
                      aria-expanded={isOpen}
                    >
                      <td className="pl-3 text-muted">
                        <ChevronRight
                          className={cn('size-4 transition-transform', isOpen && 'rotate-90')}
                          aria-hidden
                        />
                      </td>
                      <td className="px-3 py-2.5 font-semibold whitespace-nowrap tabular">{c.code}</td>
                      <td className="px-3 py-2.5">{c.label}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular">
                        {c.tariff !== null ? (
                          formatEuros(c.tariff)
                        ) : (
                          <span className="text-muted">non tarifé</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap gap-1">
                          {c.priorAgreement && <Badge tone="bloq">Accord préalable</Badge>}
                          {c.conditional && <Badge tone="alerte">Sous conditions</Badge>}
                          {c.actType && <Badge tone="brand">{ACT_TYPES[c.actType] ?? c.actType}</Badge>}
                          {c.modifiers && <Badge tone="info">Modif. {c.modifiers.split('').join(' ')}</Badge>}
                        </span>
                      </td>
                    </tr>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <tr className="bg-surface-2/60">
                          <td />
                          <td colSpan={4} className="px-3 pb-4">
                            <motion.dl
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="grid gap-x-6 gap-y-1.5 overflow-hidden pt-1 text-[14px] sm:grid-cols-[180px_1fr]"
                            >
                              <dt className="text-muted">Rubrique</dt>
                              <dd>
                                {c.subparagraph || '—'}
                                {c.grp ? ` · regroupement ${c.grp}` : ''}
                              </dd>
                              {c.tariff2 !== null && (
                                <>
                                  <dt className="text-muted">Tarif hors secteur 1 / OPTAM</dt>
                                  <dd className="tabular">{formatEuros(c.tariff2)}</dd>
                                </>
                              )}
                              <dt className="text-muted">Gestes complémentaires</dt>
                              <dd>{c.gestures || '—'}</dd>
                              <dt className="text-muted">Notes de facturation</dt>
                              <dd className="whitespace-pre-line">
                                {c.notes ? c.notes.split(' | ').join('\n') : '—'}
                              </dd>
                            </motion.dl>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </Fragment>
                );
              })}
              {data && !data.items.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted">
                    Aucun code CCAM ne correspond à « {dq} ».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function NgapSearch() {
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const { data, isPending } = useNgapSearch(dq);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Lettre clé, coefficient ou libellé (ex. TO 90, AMI, consultation)"
        />
        {data && <Count shown={data.items.length} total={data.total} />}
      </div>
      {isPending ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full text-[15px]">
            <thead className="bg-surface-2 text-left text-[13px] text-muted">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Cotation</th>
                <th className="px-3 py-2.5 font-semibold">Libellé</th>
                <th className="px-3 py-2.5 font-semibold">Rubrique de la NGAP</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((a, i) => (
                <tr key={`${a.letter}-${a.coef}-${i}`} className="border-t border-line align-top">
                  <td className="px-3 py-2.5 font-semibold whitespace-nowrap tabular">
                    {a.letter}
                    {a.altLetter ? ` / ${a.altLetter}` : ''}
                    {a.coef !== null ? ` ${String(a.coef).replace('.', ',')}` : ''}
                    {a.priorAgreement && (
                      <span className="ml-2 align-middle">
                        <Badge tone="bloq">AP</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">{a.label}</td>
                  <td className="px-3 py-2.5 text-[13.5px] text-muted">{a.section}</td>
                </tr>
              ))}
              {data && !data.items.length && (
                <tr>
                  <td colSpan={3} className="px-4 py-10 text-center text-muted">
                    Aucun acte NGAP ne correspond à « {dq} ».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[13px] text-muted">
        AP : accord préalable. Les lettres clés seules (annexe 2) apparaissent lorsque vous lancez une
        recherche.
      </p>
    </div>
  );
}
