import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapColumns, type FieldKey } from '@cfs/shared';
import {
  applyHistoryOps,
  buildReferentiels,
  demoHistory,
  demoRows,
  historyChanges,
  normalizeRows,
  orphanImplementations,
  RULES,
  runControl,
  verifyAct,
  type HistAct,
  type RawRow,
} from '../src/index.js';
import { defaultParams, REPO, seedReferentiels } from './parity/harness.js';

const refs = seedReferentiels();
const params = defaultParams(refs);

/** Contrôle d'un petit export construit en mémoire. */
function control(
  rows: Record<string, string>[],
  opts: {
    history?: HistAct[];
    overrides?: Record<string, { enabled?: boolean; severity?: 'bloq' | 'alerte' | 'info' }>;
    refsOverride?: typeof refs;
  } = {},
) {
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const mapping = mapColumns(headers);
  const actes = normalizeRows(rows as RawRow[], { mapping });
  return runControl({
    actes,
    history: opts.history ?? [],
    columns: new Set(Object.keys(mapping) as FieldKey[]),
    params,
    refs: opts.refsOverride ?? refs,
    overrides: opts.overrides,
  });
}
const row = (o: Record<string, string>) => ({
  date_acte: '04/12/2026',
  praticien: 'Dr A',
  n_dossier_patient: 'P1',
  ...o,
});

describe('catalogue', () => {
  const official = JSON.parse(readFileSync(join(REPO, 'docs', 'catalogue-regles.json'), 'utf8'));

  it('163 règles, mêmes id, catégories, gravités, libellés et activations que le catalogue officiel', () => {
    const legacy = RULES.filter((r) => r.origin === 'legacy');
    expect(legacy).toHaveLength(163);
    expect(
      legacy.map((r) => ({
        id: r.id,
        categorie: r.category,
        gravite: r.defaultSeverity,
        libelle: r.label,
        source: r.source,
        actif_par_defaut: r.defaultEnabled,
      })),
    ).toEqual(official.regles);
    expect(legacy.filter((r) => !r.defaultEnabled)).toHaveLength(22);
    expect(orphanImplementations()).toEqual([]);
  });
});

describe('configuration du centre', () => {
  const rows = [row({ code_acte: 'C' }), row({ code_acte: 'HBMD038', dents: '16' })];

  it('les règles désactivées par défaut ne produisent rien', () => {
    const r = control([row({ code_acte: '' })]);
    expect(r.issues.some((i) => i.ruleId === 'A1')).toBe(false);
  });

  it('une règle peut être réactivée, désactivée ou changer de gravité', () => {
    expect(control(rows).issues.find((i) => i.ruleId === 'S1')?.severity).toBe('bloq');
    expect(
      control(rows, { overrides: { S1: { severity: 'info' } } }).issues.find((i) => i.ruleId === 'S1')
        ?.severity,
    ).toBe('info');
    expect(
      control(rows, { overrides: { S1: { enabled: false } } }).issues.some((i) => i.ruleId === 'S1'),
    ).toBe(false);
    expect(
      control([row({ code_acte: '' })], { overrides: { A1: { enabled: true } } }).issues.some(
        (i) => i.ruleId === 'A1',
      ),
    ).toBe(true);
  });

  it('dédoublonne les règles « patient » par séance', () => {
    const r = control(
      [row({ code_acte: 'C', nir: '123' }), row({ code_acte: 'HBMD038', dents: '16', nir: '123' })],
      { overrides: { A2: { enabled: true } } },
    );
    expect(r.issues.filter((i) => i.ruleId === 'A2')).toHaveLength(1);
  });

  it('signale les règles non évaluées faute de colonne', () => {
    const r = control([row({ code_acte: 'C' })]);
    expect(r.skipped.find((s) => s.ruleId === 'D3')?.missing).toEqual(['cr']);
    expect(r.skipped.some((s) => s.ruleId === 'S1')).toBe(false);
  });

  it('donne une clé stable à chaque point', () => {
    const a = control(rows).issues.find((i) => i.ruleId === 'S1')!;
    const b = control(rows).issues.find((i) => i.ruleId === 'S1')!;
    expect(a.key).toBe(b.key);
    expect(a.key).toContain('S1|P1|2026-12-04|C');
  });
});

describe('S11 (seulement sans référentiel CCAM)', () => {
  const twoScalings = [
    row({ code_acte: 'HBJD001', honoraire_facture: '28.92', prix_unitaire: '28.92' }),
    row({ code_acte: 'HBJD001', honoraire_facture: '28.92', prix_unitaire: '28.92', n_facture: 'X' }),
  ];
  it('positif : deux détartrages à taux plein sans CCAM chargée', () => {
    const noCcam = buildReferentiels({ ...rawOf(), ccam: null });
    expect(control(twoScalings, { refsOverride: noCcam }).issues.some((i) => i.ruleId === 'S11')).toBe(true);
  });
  it('négatif : avec la CCAM, c’est DA2 qui s’applique', () => {
    const r = control(twoScalings);
    expect(r.issues.some((i) => i.ruleId === 'S11')).toBe(false);
  });
});

function rawOf() {
  const seed = (f: string) => JSON.parse(readFileSync(join(REPO, 'data-seed', f), 'utf8'));
  const ngap = seed('ngap.json');
  return {
    ccam: seed('ccam-v84.json'),
    ngap: { actes: ngap.actes, lettres: ngap.lettres },
    tarifsNgap: {},
    hlf: {},
    c2s: {},
    c2sOdf: {},
    c2sOdfPreChirurgie: 381.12,
    listes: seed('listes-regles.json'),
  };
}

describe('historique', () => {
  it('un avoir retire l’acte qu’il annule ; une réimportation ne crée pas de doublon', () => {
    const store = new Map<string, HistAct>();
    const day1 = normalizeRows(
      [
        row({ code_acte: 'HBMD038', dents: '16', n_facture: 'F1' }),
        row({ code_acte: 'C', n_facture: 'F2' }),
      ] as RawRow[],
      {
        mapping: mapColumns([
          'date_acte',
          'praticien',
          'n_dossier_patient',
          'code_acte',
          'dents',
          'n_facture',
        ]),
      },
    );
    applyHistoryOps(store, historyChanges(day1, 'jour1.csv').ops);
    applyHistoryOps(store, historyChanges(day1, 'jour1.csv').ops);
    expect(store.size).toBe(2);
    const avoir = normalizeRows([row({ code_acte: 'C', n_facture: 'F2', nature: 'A' })] as RawRow[], {
      mapping: mapColumns([
        'date_acte',
        'praticien',
        'n_dossier_patient',
        'code_acte',
        'n_facture',
        'nature',
      ]),
    });
    applyHistoryOps(store, historyChanges(avoir, 'jour2.csv').ops);
    expect([...store.values()].map((h) => h.code)).toEqual(['HBMD038']);
  });
});

describe('exemple fictif et « Vérifier un acte »', () => {
  it('l’exemple produit des points sur ses patients fictifs', () => {
    const { headers, rows } = demoRows('2026-12-04');
    const mapping = mapColumns(headers);
    const actes = normalizeRows(rows, { mapping });
    const r = runControl({
      actes,
      history: demoHistory('2026-12-04'),
      columns: new Set(Object.keys(mapping) as FieldKey[]),
      params,
      refs,
    });
    const ids = new Set(r.issues.map((i) => i.ruleId));
    for (const id of ['S1', 'H1', 'O5', 'MD2', 'MD8', 'S12', 'N5']) expect(ids, id).toContain(id);
    expect(r.historyPatients).toBeGreaterThan(0);
  });

  it('acte autorisé, puis refusé avec la date à laquelle il redevient possible', () => {
    const env = { history: [] as HistAct[], params, refs };
    expect(
      verifyAct(
        {
          patient: 'P9',
          code: 'HBMD038',
          coef: '',
          teeth: '16',
          date: '2026-12-04',
          practitioner: 'Dr A',
          others: [],
        },
        env,
      ).status,
    ).toBe('autorise');

    const history: HistAct[] = ['2026-08-01', '2026-10-01'].map((date, i) => ({
      id: `h${i}`,
      patient: 'P9',
      date,
      code: 'HBJD001',
      teeth: '',
      invoice: `H${i}`,
      coef: null,
      practitioner: 'Dr A',
      specialty: 'OMNI',
      amount: 28.92,
      nir: '',
      birth: '1980-03-10',
      semester: '',
      source: 'passé.csv',
    }));
    const v = verifyAct(
      {
        patient: 'P9',
        code: 'HBJD001',
        coef: '',
        teeth: '',
        date: '2026-12-04',
        practitioner: 'Dr A',
        others: [],
      },
      { ...env, history },
    );
    expect(v.status).toBe('a-verifier');
    expect(v.issues.map((i) => i.ruleId)).toContain('S12');
    expect(v.possibleFrom).toBe('2027-01-31');
    expect(v.related).toHaveLength(2);
  });

  it('acte non autorisé : dent déjà extraite', () => {
    const history: HistAct[] = [
      {
        id: 'x',
        patient: 'P8',
        date: '2026-03-01',
        code: 'HBGD036',
        teeth: '46',
        invoice: 'X',
        coef: null,
        practitioner: 'Dr A',
        specialty: 'OMNI',
        amount: null,
        nir: '',
        birth: null,
        semester: '',
        source: 'passé.csv',
      },
    ];
    const v = verifyAct(
      {
        patient: 'P8',
        code: 'HBMD038',
        coef: '',
        teeth: '46',
        date: '2026-12-04',
        practitioner: 'Dr A',
        others: [],
      },
      { history, params, refs },
    );
    expect(v.status).toBe('non-autorise');
    expect(v.issues.map((i) => i.ruleId)).toContain('H1');
    expect(v.possibleFrom).toBeNull();
  });
});
