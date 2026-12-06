/**
 * Exécution du NOUVEAU moteur sur un scénario de parité (utilisé par les tests et par
 * scripts/legacy-parity.mjs) : exports passés versés dans l'historique, puis export du jour contrôlé,
 * toutes règles actives, paramètres par défaut — exactement comme le script fait avec le legacy.
 */
import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { mapColumns, type FieldKey } from '@cfs/shared';
import { readExport } from '../../../../apps/server/src/services/import/read.js';
import {
  applyHistoryOps,
  buildReferentiels,
  historyChanges,
  normalizeRows,
  orderHistory,
  runControl,
  RULES,
  type HistAct,
  type RawReferentiels,
  type Referentiels,
  type RunParams,
} from '../../src/index.js';

export const REPO = resolve(import.meta.dirname, '..', '..', '..', '..');
const seed = (f: string) => JSON.parse(readFileSync(join(REPO, 'data-seed', f), 'utf8'));

export interface Scenario {
  name: string;
  /** Fichiers relatifs à la racine du dépôt. */
  today: string;
  past?: string[];
}

export interface ParityIssue {
  id: string;
  line: number;
  patient: string;
  sev: string;
  msg: string;
}

let refsCache: Referentiels | null = null;

/** Référentiels livrés (data-seed), comme au premier lancement du logiciel. */
export function seedReferentiels(): Referentiels {
  if (refsCache) return refsCache;
  const ngap = seed('ngap.json');
  const tarifs = seed('tarifs-ngap.json') as {
    tarifs: { code: string; effectiveDate: string; value: number }[];
  };
  const tarifsNgap: Record<string, [string, number][]> = {};
  for (const t of tarifs.tarifs) (tarifsNgap[t.code] ??= []).push([t.effectiveDate, t.value]);
  for (const l of Object.values(tarifsNgap)) l.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const odf = seed('c2s-odf.json');
  const raw: RawReferentiels = {
    ccam: seed('ccam-v84.json'),
    ngap: { actes: ngap.actes, lettres: ngap.lettres },
    tarifsNgap,
    hlf: Object.fromEntries(
      seed('hlf.json').plafonds.map((p: { code: string; panier: string; plafond: number }) => [
        p.code,
        [p.panier, p.plafond],
      ]),
    ),
    c2s: Object.fromEntries(
      seed('c2s-dentaire.json').tarifs.map(
        (t: { code: string; codification: string; tarifResponsabilite: number; tarifMaximum: number }) => [
          t.code,
          [t.codification, t.tarifResponsabilite, t.tarifMaximum],
        ],
      ),
    ),
    c2sOdf: Object.fromEntries(
      odf.tarifs.map(
        (t: { coef: number; tarifResponsabilite: number; tarifMaximum: number; libelle: string }) => [
          String(t.coef),
          [t.tarifResponsabilite, t.tarifMaximum, t.libelle],
        ],
      ),
    ),
    c2sOdfPreChirurgie: odf.preChirurgieOu16Ans.tarifMaximum,
    listes: seed('listes-regles.json'),
  };
  refsCache = buildReferentiels(raw);
  return refsCache;
}

export function defaultParams(refs: Referentiels): RunParams {
  const d = refs.l.parametresParDefaut as Record<string, string>;
  return {
    devis: d.devis!,
    consent: d.consent!,
    radio: d.radio!,
    dent: d.dent!,
    delai: d.delai!,
    hlf: d.hlf ?? '',
    specialties: {},
  };
}

/** Toutes les règles actives (le script de parité les active toutes dans le legacy). */
export const ALL_ENABLED = Object.fromEntries(RULES.map((r) => [r.id, { enabled: true }]));

function load(file: string) {
  const parsed = readExport(readFileSync(join(REPO, file)), basename(file));
  const mapping = mapColumns(parsed.headers);
  return { parsed, mapping, actes: normalizeRows(parsed.rows, { mapping, specialties: {} }) };
}

export function runScenario(sc: Scenario): ParityIssue[] {
  const refs = seedReferentiels();
  const store = new Map<string, HistAct>();
  for (const p of sc.past ?? []) applyHistoryOps(store, historyChanges(load(p).actes, basename(p)).ops);

  const { actes, mapping } = load(sc.today);
  const patients = [...new Set(actes.map((a) => a.patient).filter(Boolean))];
  const result = runControl({
    actes,
    history: orderHistory([...store.values()], patients),
    columns: new Set(Object.keys(mapping) as FieldKey[]),
    params: defaultParams(refs),
    refs,
    overrides: ALL_ENABLED,
  });
  return result.issues.map((i) => ({
    id: i.ruleId,
    line: i.line,
    patient: i.patient,
    sev: i.severity,
    msg: i.message,
  }));
}

export const issueSignature = (i: ParityIssue): string => `${i.id}|${i.line}|${i.msg}`;
