import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { CheckCheck, ChevronRight, Eye, FileText, ShieldCheck, UserRound } from 'lucide-react';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { formatEuros, formatIsoDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { worstOf } from './useControlFilters';
import type { ControlGroup, ControlIssue, GroupBy } from './types';

/** Liseré coloré à gauche de chaque point (classes écrites en entier pour Tailwind). */
const ACCENT_BAR: Record<ControlIssue['severity'], string> = {
  bloq: 'bg-bloq',
  alerte: 'bg-alerte',
  info: 'bg-info',
};

const STATUS_META = {
  vu: { label: 'Vu', icon: Eye, cls: 'border-info/30 bg-info-soft text-info' },
  corrige: { label: 'Corrigé', icon: CheckCheck, cls: 'border-ok/30 bg-ok-soft text-ok' },
  justifie: { label: 'Justifié', icon: ShieldCheck, cls: 'border-ok/30 bg-ok-soft text-ok' },
} as const;

function IssueRow({
  issue,
  selected,
  onOpen,
}: {
  issue: ControlIssue;
  selected: boolean;
  onOpen: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  const st = issue.status ? STATUS_META[issue.status] : null;
  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      data-selected={selected || undefined}
      className={cn(
        'group relative flex w-full items-start gap-3 rounded-lg border border-transparent px-3 py-3 text-left transition-colors',
        'hover:bg-surface-2',
        selected && 'border-line-strong bg-surface-2',
        (issue.status === 'corrige' || issue.status === 'justifie') && 'opacity-60',
      )}
    >
      <span
        className={cn('absolute top-3 bottom-3 left-0 w-[3px] rounded-full', ACCENT_BAR[issue.severity])}
        aria-hidden
      />
      <SeverityBadge severity={issue.severity} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{issue.label}</span>
          {st && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[12px] font-semibold',
                st.cls,
              )}
            >
              <st.icon className="size-3.5" aria-hidden />
              {st.label}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[15px]">{issue.message}</span>
        <span className="mt-1 block text-[13px] text-muted">
          {issue.category} · {issue.ruleId} · {issue.source} · ligne {issue.line}
          {issue.comment ? ` · « ${issue.comment} »` : ''}
        </span>
      </span>
      <ChevronRight
        className="mt-1 size-5 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
    </button>
  );
}

function GroupCard({
  g,
  groupBy,
  selectedKey,
  onOpen,
}: {
  g: ControlGroup;
  groupBy: GroupBy;
  selectedKey: string | null;
  onOpen: (issue: ControlIssue, group: ControlGroup) => void;
}) {
  const worst = worstOf(g.issues);
  const head = groupBy === 'patient';
  const title = head
    ? g.patientName || `Dossier ${g.patientId}`
    : g.invoices.length
      ? `Facture ${g.invoices.join(', ')}`
      : 'Sans n° de facture';
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
      <div className="grid gap-4 p-4 md:grid-cols-[260px_1fr] md:p-5">
        <div className="min-w-0 border-line md:border-r md:pr-5">
          <div className="flex items-center gap-2">
            {head ? (
              <UserRound className="size-4 text-muted" aria-hidden />
            ) : (
              <FileText className="size-4 text-muted" aria-hidden />
            )}
            <h3 className="truncate font-sans text-[17px] font-semibold">{title}</h3>
          </div>
          <div className="mt-1 space-y-0.5 text-[13px] leading-snug text-muted">
            <div>
              Dossier {g.patientId}
              {g.age !== null ? ` · ${g.age} ans` : ''}
            </div>
            <div>
              {head
                ? g.invoices.length
                  ? `Facture ${g.invoices.join(', ')}`
                  : 'Sans n° de facture'
                : g.patientName || ''}
            </div>
            <div>
              {formatIsoDate(g.date)} · {g.practitioner || 'praticien non renseigné'}
              {g.specialty ? ` (${g.specialty})` : ''}
            </div>
          </div>
          <ul className="mt-2 space-y-0.5 text-[13px]">
            {g.actes.map((a) => (
              <li
                key={a.line}
                className={cn('tabular flex justify-between gap-2', a.cancel && 'text-muted line-through')}
              >
                <span className="truncate">
                  {a.avoir ? 'Avoir ' : ''}
                  {a.code || '(sans code)'}
                  {a.coef ? ` ${a.coef}` : ''}
                  {a.dent ? ` · dent ${a.dent}` : ''}
                  {a.modifiers ? ` · ${a.modifiers}` : ''}
                </span>
                <span className="text-muted">{a.amount !== null ? formatEuros(a.amount) : '—'}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <SeverityBadge severity={worst} />
          </div>
        </div>
        <div className="min-w-0">
          {g.issues.length ? (
            <div className="space-y-1">
              {g.issues.map((iss) => (
                <IssueRow
                  key={iss.key}
                  issue={iss}
                  selected={selectedKey === iss.key}
                  onOpen={() => onOpen(iss, g)}
                />
              ))}
            </div>
          ) : (
            <p className="px-3 py-3 text-muted">Aucune anomalie détectée pour cette séance.</p>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Liste des séances (ou factures) et de leurs points, virtualisée : seules les cartes visibles
 * sont rendues, ce qui reste fluide avec des milliers de séances.
 */
export function IssueGroups({
  groups,
  groupBy,
  selectedKey,
  selectedGroupIndex,
  onOpen,
}: {
  groups: ControlGroup[];
  groupBy: GroupBy;
  selectedKey: string | null;
  selectedGroupIndex: number;
  onOpen: (issue: ControlIssue, group: ControlGroup) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    setOffset(listRef.current?.offsetTop ?? 0);
  }, [groups.length]);

  const virtualizer = useWindowVirtualizer({
    count: groups.length,
    estimateSize: () => 190,
    overscan: 6,
    scrollMargin: offset,
    gap: 12,
  });

  // Point sélectionné au clavier hors de l'écran : on fait défiler jusqu'à sa séance.
  useEffect(() => {
    if (selectedGroupIndex >= 0) virtualizer.scrollToIndex(selectedGroupIndex, { align: 'auto' });
  }, [selectedGroupIndex, virtualizer]);

  if (!groups.length) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
        <h3 className="text-xl">Aucun point pour ces filtres</h3>
        <p className="mt-1 text-muted">Modifiez la gravité, la catégorie, le praticien ou la recherche.</p>
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      role="region"
      aria-label="Points du contrôle"
      style={{ height: virtualizer.getTotalSize(), position: 'relative' }}
    >
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={groups[item.index]!.key}
          data-index={item.index}
          ref={virtualizer.measureElement}
          className="absolute top-0 left-0 w-full"
          style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
        >
          <GroupCard g={groups[item.index]!} groupBy={groupBy} selectedKey={selectedKey} onOpen={onOpen} />
        </div>
      ))}
    </div>
  );
}
