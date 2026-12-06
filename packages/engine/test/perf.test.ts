import { describe, expect, it } from 'vitest';
import { mapColumns, type FieldKey } from '@cfs/shared';
import { normalizeRows, runControl, type Antecedent, type HistAct, type RawRow } from '../src/index.js';
import { defaultParams, seedReferentiels } from './parity/harness.js';

/**
 * Performance du moteur (données FICTIVES générées). Lancé après les autres tests, seul
 * (projet « performance » de vitest.config.ts), pour mesurer sans concurrence.
 */
const refs = seedReferentiels();
const params = {
  ...defaultParams(refs),
  absentKeywords: 'extraction, extraite, avulsion, absente, agénésie',
  flagKeywords: 'ALD, grossesse, allergie, anticoagulant',
};

describe('performance', () => {
  it('25 000 lignes, 200 000 actes d’historique et 20 000 antécédents contrôlés en moins de 3 s', () => {
    const codes = ['HBMD038', 'HBJD001', 'C', 'G', 'HBLD634', 'AMI', 'TO', 'HBQK002', 'MCS', 'CS'];
    const headers = [
      'date_acte',
      'praticien',
      'specialite',
      'n_dossier_patient',
      'date_naissance',
      'code_acte',
      'dents',
      'coefficient',
      'n_facture',
      'honoraire_facture',
      'brss_facture',
    ];
    const rows: RawRow[] = [];
    for (let i = 0; i < 25_000; i++) {
      const code = codes[i % codes.length]!;
      rows.push(Object.fromEntries(headers.map((h) => [h, ''])) as RawRow);
      Object.assign(rows[i]!, {
        date_acte: `${String(1 + (i % 28)).padStart(2, '0')}/11/2026`,
        praticien: `Dr ${i % 15}`,
        specialite: code === 'G' ? 'MG' : 'OMNI',
        n_dossier_patient: String(10_000 + (i % 5000)),
        date_naissance: '10/03/1980',
        code_acte: code,
        dents: code.startsWith('HB') ? String(11 + (i % 8)) : '',
        coefficient: code === 'TO' ? '90' : code === 'AMI' ? '1' : '',
        n_facture: `F${i}`,
        honoraire_facture: '30',
        brss_facture: '30',
      });
    }
    const history: HistAct[] = [];
    for (let i = 0; i < 200_000; i++) {
      const code = codes[i % codes.length]!;
      history.push({
        id: `h${i}`,
        patient: String(10_000 + (i % 5000)),
        date: `20${22 + (i % 4)}-${String(1 + (i % 12)).padStart(2, '0')}-15`,
        code,
        teeth: code.startsWith('HB') ? String(11 + (i % 8)) : '',
        invoice: `H${i}`,
        coef: code === 'TO' ? 90 : null,
        practitioner: `Dr ${i % 15}`,
        specialty: 'OMNI',
        amount: 30,
        nir: '',
        birth: '1980-03-10',
        semester: '',
        source: 'ancien.csv',
      });
    }
    const labels = ['Carie', 'Extraction', 'ALD diabète', 'Hypertension'];
    const antecedents: Antecedent[] = [];
    for (let i = 0; i < 20_000; i++) {
      antecedents.push({
        patient: String(10_000 + (i % 5000)),
        date: '2026-03-15',
        type: 'Dossier',
        label: labels[Math.floor(i / 5000) % labels.length]!, // chaque patient a les 4 libellés
        teeth: [String(11 + (i % 8))],
        code: '',
      });
    }
    const t0 = performance.now();
    const mapping = mapColumns(headers);
    const actes = normalizeRows(rows, { mapping });
    const r = runControl({
      actes,
      history,
      antecedents,
      columns: new Set(Object.keys(mapping) as FieldKey[]),
      params,
      refs,
    });
    const ms = performance.now() - t0;
    expect(r.historyActs).toBe(200_000);
    expect(r.issues.some((i) => i.ruleId === 'AT1')).toBe(true);
    expect(ms).toBeLessThan(3000);
  }, 60_000);
});
