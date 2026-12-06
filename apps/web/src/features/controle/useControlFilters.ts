/**
 * Filtrage, regroupement, tri et indicateurs de l'écran Contrôle (logique d'affichage uniquement :
 * aucune règle métier ici, les points viennent du moteur côté serveur).
 */
import { useMemo } from 'react';
import type { ControlView } from '@cfs/shared';
import type { Kpis } from './SummaryPanel';
import type { Filters } from './IssueToolbar';
import { SEVERITY_ORDER, type ControlGroup, type ControlIssue, type Severity } from './types';

const normalize = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type WorstSeverity = Severity | 'ok';
const ORDER_WITH_OK: Record<WorstSeverity, number> = { ...SEVERITY_ORDER, ok: 3 };

export const worstOf = (issues: ControlIssue[]): WorstSeverity =>
  issues.reduce<WorstSeverity>(
    (w, i) => (ORDER_WITH_OK[i.severity] < ORDER_WITH_OK[w] ? i.severity : w),
    'ok',
  );

/** Regroupement « par facture » : une séance est découpée selon les n° de facture de ses lignes. */
function byInvoice(groups: ControlGroup[]): ControlGroup[] {
  const out: ControlGroup[] = [];
  for (const g of groups) {
    const invoices = [...new Set(g.actes.map((a) => a.invoice))];
    if (invoices.length <= 1) {
      out.push(g);
      continue;
    }
    for (const inv of invoices) {
      const actes = g.actes.filter((a) => a.invoice === inv);
      const lines = new Set(actes.map((a) => a.line));
      out.push({
        ...g,
        key: `${g.key}#${inv}`,
        invoices: inv ? [inv] : [],
        actes,
        issues: g.issues.filter((i) => lines.has(i.line)),
      });
    }
  }
  return out;
}

export function useControlView(view: ControlView | null | undefined, filters: Filters) {
  return useMemo(() => {
    const groupsAll = view?.groups ?? [];
    const words = normalize(filters.query).split(/\s+/).filter(Boolean);
    const groupText = (g: ControlGroup): string =>
      normalize(
        [
          g.patientName,
          g.patientId,
          g.invoices.join(' '),
          g.practitioner,
          ...g.actes.map((a) => a.code),
        ].join(' '),
      );
    const matches = (g: ControlGroup, i?: ControlIssue): boolean => {
      if (!words.length) return true;
      const text =
        groupText(g) + ' ' + (i ? normalize([i.ruleId, i.label, i.message, i.category].join(' ')) : '');
      return words.every((w) => text.includes(w));
    };

    const source = filters.groupBy === 'facture' ? byInvoice(groupsAll) : groupsAll;
    const visible: ControlGroup[] = [];
    for (const g of source) {
      if (filters.practitioner !== 'tout' && g.practitioner !== filters.practitioner) continue;
      const issues = g.issues.filter(
        (i) =>
          (filters.severity === 'tout' || i.severity === filters.severity) &&
          (filters.category === 'tout' || i.category === filters.category) &&
          (!filters.hideDone || (i.status !== 'corrige' && i.status !== 'justifie')) &&
          matches(g, i),
      );
      const conformShown =
        filters.showConform &&
        !g.issues.length &&
        filters.severity === 'tout' &&
        filters.category === 'tout' &&
        matches(g);
      if (issues.length || conformShown) {
        visible.push({
          ...g,
          issues: [...issues].sort(
            (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.line - b.line,
          ),
        });
      }
    }
    visible.sort((a, b) => ORDER_WITH_OK[worstOf(a.issues)] - ORDER_WITH_OK[worstOf(b.issues)]);

    // Ordre de parcours au clavier (J / K) : celui de l'affichage.
    const ordered = visible.flatMap((g, groupIndex) =>
      g.issues.map((issue) => ({ issue, group: g, groupIndex })),
    );

    const all = groupsAll.flatMap((g) => g.issues);
    const counts: Record<Severity, number> = { bloq: 0, alerte: 0, info: 0 };
    const cats = new Map<string, number>();
    for (const i of all) {
      counts[i.severity]++;
      cats.set(i.category, (cats.get(i.category) ?? 0) + 1);
    }
    const categories = [...cats.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const s = view?.summary;
    const kpis: Kpis = {
      actes: s?.rows ?? 0,
      neutralized: s?.neutralized ?? 0,
      blockingLines: s?.blockingLines ?? 0,
      alertLines: s?.alertLines ?? 0,
      alerts: s?.counts.alerte ?? 0,
      infos: s?.counts.info ?? 0,
      conformPct: s && s.rows ? (100 * (s.rows - s.blockingLines)) / s.rows : 100,
      blockedAmount: s?.blockedAmount ?? 0,
      totalAmount: s?.totalAmount ?? 0,
    };
    const done = all.filter((i) => i.status === 'corrige' || i.status === 'justifie').length;

    return { visible, ordered, counts, categories, kpis, done, total: all.length };
  }, [view, filters]);
}
