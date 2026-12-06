import { describe, expect, it } from 'vitest';
import { mapAntecedentColumns, mapColumns, type FieldKey } from '@cfs/shared';
import {
  antecedentKey,
  keywordList,
  matchKeyword,
  normalizeAntecedent,
  normalizeRows,
  RULES_BY_ID,
  runControl,
  type Antecedent,
  type RawRow,
} from '../src/index.js';
import { defaultParams, seedReferentiels } from './parity/harness.js';

// Données FICTIVES.
const refs = seedReferentiels();
const params = {
  ...defaultParams(refs),
  absentKeywords: 'extraction, extraite, avulsion, absente, agénésie',
  flagKeywords: 'ALD, grossesse',
};

function control(rows: Record<string, string>[], antecedents: Antecedent[], p = params) {
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const mapping = mapColumns(headers);
  return runControl({
    actes: normalizeRows(rows as RawRow[], { mapping }),
    history: [],
    antecedents,
    columns: new Set(Object.keys(mapping) as FieldKey[]),
    params: p,
    refs,
  }).issues;
}
const act = (o: Record<string, string>) => ({
  date_acte: '04/12/2026',
  praticien: 'Dr A',
  n_dossier_patient: 'P1',
  ...o,
});
const ante = (o: Partial<Antecedent>): Antecedent => ({
  patient: 'P1',
  date: '2026-03-10',
  type: '',
  label: '',
  teeth: [],
  code: '',
  ...o,
});
const ids = <T extends { ruleId: string }>(issues: T[], id: string): T[] =>
  issues.filter((i) => i.ruleId === id);

describe('catalogue des règles propres à la refonte', () => {
  it('AT1 et AT2 sont dans la catégorie Antécédents, hors catalogue officiel', () => {
    expect(RULES_BY_ID.get('AT1')).toMatchObject({ origin: 'refonte', category: 'Antécédents' });
    expect(RULES_BY_ID.get('AT2')).toMatchObject({ origin: 'refonte', defaultSeverity: 'info' });
  });
});

describe('AT1 : acte sur une dent notée absente au dossier', () => {
  const soin = [act({ code_acte: 'HBMD038', dents: '36' })];

  it('positif : antécédent antérieur « extraction » sur la même dent', () => {
    const out = ids(control(soin, [ante({ label: 'Extraction', teeth: ['36'] })]), 'AT1');
    expect(out).toHaveLength(1);
    expect(out[0]!.message).toContain('dent 36 : dent notée absente au dossier patient le 10/03/2026');
    expect(out[0]!.severity).toBe('alerte');
  });

  it('positif : code d’avulsion au dossier, sans mot-clé', () => {
    expect(ids(control(soin, [ante({ code: 'HBGD036', teeth: ['36'] })]), 'AT1')).toHaveLength(1);
  });

  it('négatif : autre dent, antécédent postérieur, autre patient ou mot absent', () => {
    expect(ids(control(soin, [ante({ label: 'Extraction', teeth: ['46'] })]), 'AT1')).toHaveLength(0);
    expect(
      ids(control(soin, [ante({ label: 'Extraction', teeth: ['36'], date: '2026-12-05' })]), 'AT1'),
    ).toHaveLength(0);
    expect(
      ids(control(soin, [ante({ patient: 'P2', label: 'Extraction', teeth: ['36'] })]), 'AT1'),
    ).toHaveLength(0);
    expect(ids(control(soin, [ante({ label: 'Carie', teeth: ['36'] })]), 'AT1')).toHaveLength(0);
  });

  it('négatif : une prothèse sur une dent absente est normale (familles d’actes de H1)', () => {
    const bridge = [act({ code_acte: 'HBLD038', dents: '36' })];
    expect(ids(control(bridge, [ante({ label: 'Dent absente', teeth: ['36'] })]), 'AT1')).toHaveLength(0);
  });

  it('négatif : sans fichier d’antécédents, rien', () => {
    expect(ids(control(soin, []), 'AT1')).toHaveLength(0);
  });
});

describe('AT2 : antécédent à rapprocher de la facturation', () => {
  const two = [act({ code_acte: 'C' }), act({ code_acte: 'HBMD038', dents: '16' })];

  it('positif : un mot de la liste, un seul point par patient', () => {
    const out = ids(control(two, [ante({ type: 'Médical', label: 'ALD diabète de type 2' })]), 'AT2');
    expect(out).toHaveLength(1);
    expect(out[0]!.message).toBe(
      'Antécédent au dossier à rapprocher de la facturation : « Médical : ALD diabète de type 2 » (10/03/2026)',
    );
  });

  it('négatif : mot inclus dans un autre mot, liste vide, autre patient', () => {
    expect(ids(control(two, [ante({ label: 'Valdoxan' })]), 'AT2')).toHaveLength(0);
    expect(ids(control(two, [ante({ label: 'ALD' })], { ...params, flagKeywords: '' }), 'AT2')).toHaveLength(
      0,
    );
    expect(ids(control(two, [ante({ patient: 'P9', label: 'Grossesse' })]), 'AT2')).toHaveLength(0);
  });
});

describe('normalisation du fichier d’antécédents', () => {
  it('reconnaît les colonnes courantes et ignore les lignes sans dossier ni information', () => {
    const headers = ['N° dossier patient', 'Date', 'Catégorie', 'Antécédent', 'Dents'];
    const mapping = mapAntecedentColumns(headers);
    expect(mapping).toEqual({
      patient: 'N° dossier patient',
      date: 'Date',
      type: 'Catégorie',
      libelle: 'Antécédent',
      dent: 'Dents',
    });
    const a = normalizeAntecedent(
      {
        'N° dossier patient': '1042',
        Date: '10/03/2026',
        Catégorie: 'Dentaire',
        Antécédent: 'Extraction',
        Dents: '36 37',
      },
      mapping,
    );
    expect(a).toEqual({
      patient: '1042',
      date: '2026-03-10',
      type: 'Dentaire',
      label: 'Extraction',
      teeth: ['36', '37'],
      code: '',
    });
    expect(antecedentKey(a!)).toBe('1042|2026-03-10|Dentaire|Extraction|36,37|');
    expect(normalizeAntecedent({ 'N° dossier patient': '', Antécédent: 'X' }, mapping)).toBeNull();
    expect(normalizeAntecedent({ 'N° dossier patient': '1', Date: '01/01/2026' }, mapping)).toBeNull();
  });

  it('recherche de mots sans accents ni casse, mots entiers', () => {
    const k = keywordList('Agénésie ; dent absente\nALD');
    expect(k).toEqual(['agenesie', 'dent absente', 'ald']);
    expect(matchKeyword(ante({ label: 'AGÉNÉSIE de 35' }), k)).toBe('agenesie');
    expect(matchKeyword(ante({ label: 'Dent absente' }), k)).toBe('dent absente');
    expect(matchKeyword(ante({ label: 'Valdoxan' }), k)).toBeNull();
  });
});
