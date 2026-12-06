/**
 * Exécution du contrôle : (actes, historique, configuration, référentiels) → points de contrôle.
 *
 * C'est ici, et seulement ici, que s'appliquent :
 * - l'activation et la gravité choisies par le centre (sinon les valeurs du catalogue) ;
 * - le dédoublonnage : les règles « patient » (A2, A3, A4, M1, M2, M3, M5, C1) une fois par séance,
 *   F5 une fois par facture (comme le legacy) ;
 * - les colonnes requises : une règle dont une colonne indispensable manque n'est pas évaluée et
 *   elle est signalée.
 */
import type { FieldKey } from '@cfs/shared';
import { buildContext, type ContextInput, type Draft, type Row } from './context.js';
import type { Category, RuleOverride, Severity } from './model.js';
import { RULES, type RegisteredRule } from './registry.js';

export interface RunIssue {
  ruleId: string;
  category: Category;
  severity: Severity;
  label: string;
  source: string;
  message: string;
  /** Numéro de ligne de données (1 = première ligne après l'en-tête). */
  line: number;
  patient: string;
  date: string | null;
  code: string;
  invoice: string;
  teeth: string;
  practitioner: string;
  /** Clé stable du point (suivi « vu / corrigé / justifié », survit à une réimportation). */
  key: string;
}

export interface RunInput extends ContextInput {
  overrides?: Readonly<Record<string, RuleOverride>>;
}

export interface RunResult {
  issues: RunIssue[];
  /** Règles actives non évaluées faute de colonne, avec les colonnes manquantes. */
  skipped: { ruleId: string; missing: FieldKey[] }[];
  /** Lignes neutralisées (paires facture / avoir). */
  neutralized: number;
  /** Lignes de travail (pour les indicateurs et la sélection des actes à historiser). */
  rows: Row[];
  allRows: Row[];
  /** Actes antérieurs pris en compte et patients concernés. */
  historyActs: number;
  historyPatients: number;
  durationMs: number;
}

const ONCE_PER_SEANCE = new Set(['A2', 'A3', 'A4', 'M1', 'M2', 'M3', 'M5', 'C1']);

export const isEnabled = (rule: RegisteredRule, ov?: RuleOverride): boolean =>
  ov?.enabled ?? rule.defaultEnabled;
export const severityOf = (rule: RegisteredRule, ov?: RuleOverride): Severity =>
  ov?.severity ?? rule.defaultSeverity;

export const issueKey = (ruleId: string, r: Row): string =>
  [ruleId, r.patient, r.D ?? '', r.code, r.numFact, r.dl.join(','), r.coefN ?? ''].join('|');

export function runControl(input: RunInput): RunResult {
  const t0 = performance.now();
  const ctx = buildContext(input);
  const issues: RunIssue[] = [];
  const skipped: RunResult['skipped'] = [];
  const once = new Set<string>();

  for (const rule of RULES) {
    const ov = input.overrides?.[rule.id];
    if (!isEnabled(rule, ov)) continue;
    const missing = rule.needs.filter((f) => !input.columns.has(f));
    if (missing.length) {
      skipped.push({ ruleId: rule.id, missing: [...missing] });
      continue;
    }
    const severity = severityOf(rule, ov);
    for (const d of rule.impl.check(ctx)) {
      if (!dedupe(once, d)) continue;
      issues.push(toIssue(rule, severity, d));
    }
  }

  return {
    issues,
    skipped,
    neutralized: ctx.all.length - ctx.rows.length,
    rows: ctx.rows,
    allRows: ctx.all,
    historyActs: ctx.hx.length,
    historyPatients: new Set(ctx.hx.map((h) => h.patient)).size,
    durationMs: Math.round(performance.now() - t0),
  };
}

function dedupe(once: Set<string>, d: Draft): boolean {
  if (!ONCE_PER_SEANCE.has(d.id) && d.id !== 'F5') return true;
  const k = `${d.id}|${d.id === 'F5' ? d.row.numFact || d.row.line : d.row.key}`;
  if (once.has(k)) return false;
  once.add(k);
  return true;
}

function toIssue(rule: RegisteredRule, severity: Severity, d: Draft): RunIssue {
  const r = d.row;
  return {
    ruleId: rule.id,
    category: rule.category,
    severity,
    label: rule.label,
    source: rule.source,
    message: d.msg,
    line: r.line,
    patient: r.patient,
    date: r.D,
    code: r.code,
    invoice: r.numFact,
    teeth: r.dent,
    practitioner: r.praticien,
    key: issueKey(rule.id, r),
  };
}
