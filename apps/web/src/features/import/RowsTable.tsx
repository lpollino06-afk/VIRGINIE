import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Search } from 'lucide-react';
import type { ImportSummary } from '@cfs/shared';
import { useImportRows } from '@/api/importHooks';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatInt, plural } from '@/lib/format';

const ROW_H = 40;
const COL_W = 168;
const LINE_W = 72;

/** Lignes brutes de l'export, rapides même sur des milliers de lignes (rendu virtualisé). */
export function RowsTable({ s }: { s: ImportSummary }) {
  const { data, isPending, isError } = useImportRows(s.id);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const scrollRef = useRef<HTMLDivElement>(null);

  // Champ du contrôle alimenté par chaque colonne (affiché sous l'en-tête).
  const fieldOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of s.fields) if (f.header) m.set(f.header, f.label.split(' (')[0]!);
    return m;
  }, [s.fields]);

  const rows = useMemo(() => {
    const all = (data?.rows ?? []).map((cells, i) => ({ line: i + 1, cells }));
    return q ? all.filter((r) => r.cells.some((c) => c.toLowerCase().includes(q))) : all;
  }, [data, q]);

  // TanStack Virtual n'est pas optimisable par le compilateur React (connu, sans effet sur le rendu).
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_H,
    overscan: 12,
  });

  if (isPending) return <Skeleton className="h-[520px] rounded-xl" />;
  if (isError || !data)
    return <p className="text-bloq">Lignes indisponibles : importez à nouveau le fichier.</p>;

  const width = LINE_W + data.headers.length * COL_W;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative flex w-full max-w-sm items-center">
          <span className="sr-only">Filtrer les lignes</span>
          <Search className="pointer-events-none absolute left-3 size-4 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer : patient, code, facture…"
            className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-[15px] shadow-card"
          />
        </label>
        <span className="text-[14px] text-muted">
          {q ? `${plural(rows.length, 'ligne')} sur ${formatInt(data.total)}` : plural(data.total, 'ligne')}
          {data.total > data.rows.length && ` — ${formatInt(data.rows.length)} premières affichées`}
        </span>
      </div>

      <div
        ref={scrollRef}
        className="scroll-thin h-[560px] overflow-auto rounded-xl border border-line bg-surface shadow-card"
        role="table"
        aria-label="Lignes importées"
        aria-rowcount={rows.length}
      >
        <div style={{ width, minWidth: '100%' }}>
          <div className="sticky top-0 z-10 flex border-b border-line bg-surface-2 text-[13px]" role="row">
            <div
              className="shrink-0 px-3 py-2 font-semibold text-muted"
              style={{ width: LINE_W }}
              role="columnheader"
            >
              Ligne
            </div>
            {data.headers.map((h) => (
              <div
                key={h}
                className="shrink-0 truncate px-3 py-2"
                style={{ width: COL_W }}
                role="columnheader"
                title={h}
              >
                <div className="truncate font-semibold">{h}</div>
                <div
                  className={
                    fieldOf.has(h) ? 'truncate text-[12px] text-brand' : 'truncate text-[12px] text-muted/70'
                  }
                >
                  {fieldOf.get(h) ?? 'non utilisée'}
                </div>
              </div>
            ))}
          </div>
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((v) => {
              const r = rows[v.index]!;
              return (
                <div
                  key={v.key}
                  role="row"
                  className="absolute left-0 flex w-full border-b border-line text-[14px] hover:bg-surface-2"
                  style={{ height: ROW_H, transform: `translateY(${v.start}px)` }}
                >
                  <div
                    className="shrink-0 px-3 py-2.5 text-muted tabular"
                    style={{ width: LINE_W }}
                    role="cell"
                  >
                    {r.line}
                  </div>
                  {r.cells.map((c, i) => (
                    <div
                      key={i}
                      className="shrink-0 truncate px-3 py-2.5"
                      style={{ width: COL_W }}
                      role="cell"
                      title={c}
                    >
                      {c}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="text-[13px] text-muted">
        « Ligne » = numéro de ligne de données (la ligne du fichier est ce numéro + 1, à cause de l’en-tête).
        Le contenu de l’export reste en mémoire pendant la session et n’est pas enregistré dans la base.
      </p>
    </div>
  );
}
