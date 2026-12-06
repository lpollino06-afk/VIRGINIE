/**
 * « Vérifier un acte » avant facturation (legacy `vfRows` / `vfRun`).
 *
 * Simule la ligne prévue (et les autres actes de la séance), la contrôle avec l'historique du
 * patient et les règles actives, puis cherche à partir de quelle date un acte bloqué par une
 * règle de délai redevient possible.
 */
import { FIELD_KEYS, type FieldKey } from '@cfs/shared';
import { addDays, formatFr, type IsoDate } from './dates.js';
import { histToRow, type HistAct, type RunParams } from './context.js';
import type { RuleOverride, Severity } from './model.js';
import { normalizeRows, type RawRow } from './normalize.js';
import type { Referentiels } from './refs.js';
import { runControl, type RunIssue } from './run.js';

export interface VerifyRequest {
  patient: string;
  code: string;
  coef: string;
  teeth: string;
  date: IsoDate;
  practitioner: string;
  /** Autres actes de la séance (codes). */
  others: string[];
}

export interface VerifyResult {
  status: 'autorise' | 'a-verifier' | 'non-autorise';
  issues: RunIssue[];
  /** Date à partir de laquelle l'acte redevient possible (règles de délai). */
  possibleFrom: IsoDate | null;
  /** Actes antérieurs du patient pour ce code ou ces dents (du plus récent au plus ancien). */
  related: HistAct[];
  historyCount: number;
}

const SKIP_CATEGORIES = new Set(['Administratif', 'Mutuelle', 'Dossier']);
const SKIP_RULES = new Set(['F2', 'F1', 'NT1', 'NT2', 'A1', 'D7', 'D8', 'N3']);
/** Règles de délai : l'acte redevient possible après un certain temps. */
export const DELAY_RULES = new Set([
  'S12',
  'V2',
  'MD10',
  'H5',
  'H6',
  'MD7',
  'MD9',
  'MD19',
  'OP3',
  'PK1',
  'H4',
]);

/** Toutes les colonnes « présentes », comme le legacy (correspondance identité). */
const ALL_COLUMNS: ReadonlySet<FieldKey> = new Set(FIELD_KEYS);

interface Env {
  history: HistAct[];
  params: RunParams;
  refs: Referentiels;
  overrides?: Readonly<Record<string, RuleOverride>>;
}

function simulate(v: VerifyRequest, D: IsoDate, env: Env): RunIssue[] {
  const last = [...env.history].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];
  const base: Record<string, string> = Object.fromEntries(FIELD_KEYS.map((k) => [k, '']));
  Object.assign(base, {
    patient: v.patient,
    date: formatFr(D),
    code: v.code,
    dent: v.teeth,
    coef: v.coef,
    praticien: v.practitioner || last?.practitioner || 'PRATICIEN',
    ddn: last?.birth ? formatFr(last.birth) : '',
    nir: last?.nir || '',
    numFact: 'SIMULATION',
    nature: 'F',
    spe: last?.specialty && !v.practitioner ? last.specialty : '',
  });
  const raw: RawRow[] = [base, ...v.others.map((c) => ({ ...base, code: c, dent: '', coef: '' }))];
  const mapping = Object.fromEntries(FIELD_KEYS.map((k) => [k, k]));
  const actes = normalizeRows(raw, { mapping, specialties: env.params.specialties });
  const result = runControl({
    actes,
    history: env.history,
    columns: ALL_COLUMNS,
    params: env.params,
    refs: env.refs,
    overrides: env.overrides,
  });
  // Points de la ligne prévue, plus les points « Associations » des autres actes de la séance.
  return result.issues.filter(
    (i) =>
      (i.line === 1 || i.category === 'Associations') &&
      !SKIP_CATEGORIES.has(i.category) &&
      !SKIP_RULES.has(i.ruleId),
  );
}

export function verifyAct(v: VerifyRequest, env: Env): VerifyResult {
  const issues = simulate(v, v.date, env);
  const of = (s: Severity) => issues.filter((i) => i.severity === s);
  const bad = of('bloq');
  const warn = of('alerte');

  let possibleFrom: IsoDate | null = null;
  const delayOnly =
    (bad.length && bad.every((i) => DELAY_RULES.has(i.ruleId))) ||
    (!bad.length && warn.length && warn.every((i) => DELAY_RULES.has(i.ruleId)));
  if (delayOnly) {
    for (let n = 1; n <= 730; n++) {
      const d2 = addDays(v.date, n);
      if (!simulate(v, d2, env).some((i) => DELAY_RULES.has(i.ruleId))) {
        possibleFrom = d2;
        break;
      }
    }
  }

  const teeth = v.teeth
    ? v.teeth
        .split(/[\s,;/-]+/)
        .filter(Boolean)
        .map((d) => (/^\d$/.test(d) ? `0${d}` : d))
    : [];
  const related = env.history
    .filter((h) => h.code === v.code || (teeth.length && teeth.some((d) => histToRow(h).dl.includes(d))))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return {
    status: bad.length ? 'non-autorise' : warn.length ? 'a-verifier' : 'autorise',
    issues,
    possibleFrom,
    related,
    historyCount: env.history.length,
  };
}
