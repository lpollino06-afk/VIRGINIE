import { useDeferredValue, useState, type FormEvent } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAddTariff, useC2s, useC2sOdf, useDeleteTariff, useHlf, useTariffs } from '@/api/refHooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { formatEuros, formatIsoDate } from '@/lib/format';
import { normalizeSearch } from '@/lib/search';
import { cn } from '@/lib/cn';

const th = 'px-3 py-2.5 font-semibold';
const tableBox = 'overflow-hidden rounded-xl border border-line bg-surface shadow-card';

/** Tarifs NGAP datés : valeur en vigueur, historique, saisie d'une nouvelle valeur par le centre. */
export function TariffsPanel() {
  const { data, isPending } = useTariffs();
  const add = useAddTariff();
  const del = useDeleteTariff();
  const [form, setForm] = useState({
    code: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    value: '',
    source: '',
  });

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const value = Number(form.value.replace(',', '.'));
    add.mutate(
      {
        code: form.code.trim().toUpperCase(),
        effectiveDate: form.effectiveDate,
        value,
        source: form.source.trim(),
      },
      {
        onSuccess: () => {
          toast.success('Tarif enregistré', {
            description: `${form.code.toUpperCase()} : ${formatEuros(value)} à partir du ${formatIsoDate(form.effectiveDate)}`,
          });
          setForm((f) => ({ ...f, code: '', value: '', source: '' }));
        },
        onError: (err) =>
          toast.error('Tarif refusé', {
            description: err instanceof ApiError ? (err.detail ?? err.message) : String(err),
          }),
      },
    );
  };

  if (isPending) return <Skeleton className="h-96 rounded-xl" />;

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-[14.5px] text-muted">
        Valeur en euros de la lettre clé (métropole), multipliée par le coefficient facturé. Une nouvelle
        valeur s’applique à partir de sa date d’effet ; les valeurs livrées avec le logiciel restent dans
        l’historique.
      </p>
      <form
        onSubmit={submit}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4 shadow-card"
      >
        <label className="grid gap-1 text-[13px] text-muted">
          Lettre clé
          <input
            required
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="G, AMI…"
            className="h-10 w-28 rounded-lg border border-line bg-surface px-3 text-[15px] text-ink uppercase"
          />
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Date d’effet
          <input
            required
            type="date"
            value={form.effectiveDate}
            onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-[15px] text-ink"
          />
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Valeur (€)
          <input
            required
            inputMode="decimal"
            value={form.value}
            onChange={(e) => setForm({ ...form, value: e.target.value })}
            placeholder="30,00"
            className="h-10 w-28 rounded-lg border border-line bg-surface px-3 text-[15px] text-ink"
          />
        </label>
        <label className="grid min-w-56 flex-1 gap-1 text-[13px] text-muted">
          Source (texte officiel)
          <input
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
            placeholder="ex. avenant n° 12, JO du …"
            className="h-10 rounded-lg border border-line bg-surface px-3 text-[15px] text-ink"
          />
        </label>
        <Button type="submit" variant="primary" disabled={add.isPending}>
          <Plus className="size-4" aria-hidden /> Ajouter
        </Button>
      </form>
      <div className={tableBox}>
        <table className="w-full text-[15px]">
          <thead className="bg-surface-2 text-left text-[13px] text-muted">
            <tr>
              <th className={th}>Lettre</th>
              <th className={cn(th, 'text-right')}>En vigueur aujourd’hui</th>
              <th className={th}>Historique</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((t) => (
              <tr key={t.code} className="border-t border-line align-top">
                <td className="px-3 py-2.5 font-semibold">{t.code}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap tabular">
                  {t.current !== null ? formatEuros(t.current) : '—'}
                  {t.currentSince && (
                    <div className="text-[12.5px] text-muted">depuis le {formatIsoDate(t.currentSince)}</div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-1.5">
                    {t.history.map((h) => (
                      <span
                        key={h.effectiveDate + h.origin}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[13px] tabular',
                          h.origin === 'user'
                            ? 'border-brand/30 bg-brand-soft text-brand'
                            : 'border-line bg-surface-2',
                        )}
                      >
                        <Tooltip content={h.source || 'Saisie du centre'}>
                          <span className="cursor-help">
                            {formatIsoDate(h.effectiveDate)} : {formatEuros(h.value)}
                          </span>
                        </Tooltip>
                        {h.origin === 'user' && (
                          <button
                            type="button"
                            aria-label={`Supprimer la valeur saisie du ${formatIsoDate(h.effectiveDate)}`}
                            onClick={() => del.mutate({ code: t.code, date: h.effectiveDate })}
                            className="rounded p-0.5 hover:bg-brand/15"
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>
                        )}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-muted">
        En bleu : valeurs saisies par le centre (supprimables). Survolez une valeur pour voir sa source.
      </p>
    </div>
  );
}

function FilterBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative flex w-full max-w-sm items-center">
      <span className="sr-only">Filtrer</span>
      <Search className="pointer-events-none absolute left-3 size-4 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Filtrer : code ou libellé"
        className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-[15px] shadow-card"
      />
    </label>
  );
}

/** Plafonds HLF 2026 (paniers RAC 0 et RAC modéré). */
export function HlfTable() {
  const { data, isPending } = useHlf();
  const [q, setQ] = useState('');
  const dq = normalizeSearch(useDeferredValue(q));
  if (isPending) return <Skeleton className="h-96 rounded-xl" />;
  const rows = (data ?? []).filter((r) => !dq || normalizeSearch(`${r.code} ${r.label}`).includes(dq));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterBox value={q} onChange={setQ} />
        <span className="text-[14px] text-muted">
          {rows.length} plafonds · en vigueur au {data?.[0] ? formatIsoDate(data[0].effectiveDate) : '—'}
        </span>
      </div>
      <div className={tableBox}>
        <table className="w-full text-[15px]">
          <thead className="bg-surface-2 text-left text-[13px] text-muted">
            <tr>
              <th className={th}>Code</th>
              <th className={th}>Libellé</th>
              <th className={th}>Panier</th>
              <th className={cn(th, 'text-right')}>Plafond</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-t border-line">
                <td className="px-3 py-2.5 font-semibold tabular">{r.code}</td>
                <td className="px-3 py-2.5">{r.label}</td>
                <td className="px-3 py-2.5">
                  <span
                    className={cn(
                      'rounded-md px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap',
                      r.basket === 'RAC 0' ? 'bg-ok-soft text-ok' : 'bg-info-soft text-info',
                    )}
                  >
                    {r.basket}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap tabular">{formatEuros(r.ceiling)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Tarifs maximum C2S : dentaire (annexe XVIII) et orthodontie (arrêté du 23/02/2024). */
export function C2sTables() {
  const dent = useC2s();
  const odf = useC2sOdf();
  const [q, setQ] = useState('');
  const dq = normalizeSearch(useDeferredValue(q));
  if (dent.isPending || odf.isPending) return <Skeleton className="h-96 rounded-xl" />;
  const rows = (dent.data ?? []).filter(
    (r) => !dq || normalizeSearch(`${r.code} ${r.codification} ${r.label}`).includes(dq),
  );
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[17px]">Soins prothétiques dentaires</h3>
          <FilterBox value={q} onChange={setQ} />
        </div>
        <div className={tableBox}>
          <table className="w-full text-[15px]">
            <thead className="bg-surface-2 text-left text-[13px] text-muted">
              <tr>
                <th className={th}>Code</th>
                <th className={th}>Forfait</th>
                <th className={cn(th, 'text-right')}>Base</th>
                <th className={cn(th, 'text-right')}>Maximum C2S</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-t border-line">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold tabular">{r.code}</div>
                    <div className="line-clamp-1 text-[12.5px] text-muted">{r.label}</div>
                  </td>
                  <td className="px-3 py-2.5 tabular">{r.codification}</td>
                  <td className="px-3 py-2.5 text-right tabular">{formatEuros(r.responsibilityTariff)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular">{formatEuros(r.maxTariff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-3">
        <h3 className="text-[17px]">Orthodontie (TO)</h3>
        <div className={tableBox}>
          <table className="w-full text-[15px]">
            <thead className="bg-surface-2 text-left text-[13px] text-muted">
              <tr>
                <th className={th}>Acte</th>
                <th className={cn(th, 'text-right')}>Base</th>
                <th className={cn(th, 'text-right')}>Maximum</th>
              </tr>
            </thead>
            <tbody>
              {odf.data?.map((r) => (
                <tr key={r.coef} className="border-t border-line">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold">TO {r.coef}</div>
                    <div className="text-[12.5px] text-muted">{r.label}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular">{formatEuros(r.responsibilityTariff)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular">{formatEuros(r.maxTariff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[13px] text-muted">
          Arrêté du 23 février 2024 (panier C2S, orthopédie dento-faciale).
        </p>
      </div>
    </div>
  );
}
