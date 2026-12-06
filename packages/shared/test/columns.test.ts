import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  FIELDS,
  detectProfile,
  mapColumns,
  missingRequired,
  normHeader,
  unmappedHeaders,
} from '../src/columns.js';

// En-tête réel de l'export Veasy (docs/veasy-entete-colonnes.txt, 2e ligne).
const veasyHeaders = readFileSync(new URL('../../../docs/veasy-entete-colonnes.txt', import.meta.url), 'utf8')
  .split(/\r?\n/)[1]!
  .split(';');

describe('normalisation des en-têtes', () => {
  it('retire accents, casse et ponctuation', () => {
    expect(normHeader('N° dossier patient')).toBe('n_dossier_patient');
    expect(normHeader('  Honoraire facturé ')).toBe('honoraire_facture');
    expect(normHeader('Spécialité')).toBe('specialite');
  });
});

describe('correspondance des colonnes', () => {
  it('connaît les 48 champs du legacy', () => {
    expect(FIELDS).toHaveLength(48);
  });

  it('reconnaît 28 colonnes de l’export Veasy, dont les 4 indispensables', () => {
    const m = mapColumns(veasyHeaders);
    expect(Object.keys(m)).toHaveLength(28);
    expect(missingRequired(m)).toEqual([]);
    expect(m).toMatchObject({
      patient: 'N° dossier patient',
      nir: 'N° Sécurité sociale',
      date: 'Date Acte',
      code: 'Code Acte',
      coef: 'Coefficient lettre clé',
      montant: 'Honoraire facturé',
      base: 'BRSS facturé',
      amcNum: 'N° Adhérent AMC',
      famille: 'Code comptable', // comportement legacy, cf. QUESTIONS-METIER Q2
    });
    expect(unmappedHeaders(veasyHeaders, m)).toContain('Famille');
    expect(detectProfile(veasyHeaders)).toBe('veasy');
  });

  it('retient le premier en-tête du fichier, pas le premier alias', () => {
    // « Lettre clé » (alias de code) avant « Code Acte » : c'est l'ordre du fichier qui compte.
    expect(mapColumns(['Lettre clé', 'Code Acte']).code).toBe('Lettre clé');
  });

  it('applique les corrections manuelles', () => {
    const m = mapColumns(['Date', 'Date de facture', 'Médecin'], {
      date: 'Date de facture',
      praticien: null,
    });
    expect(m.date).toBe('Date de facture');
    expect(m.praticien).toBeUndefined();
    expect(missingRequired(m)).toEqual(['praticien', 'patient', 'code']);
  });

  it('ignore une correction vers un en-tête absent du fichier', () => {
    expect(mapColumns(['Date Acte'], { date: 'Inexistante' }).date).toBe('Date Acte');
  });

  it('détecte un export d’un autre logiciel', () => {
    expect(detectProfile(['date', 'praticien', 'dossier', 'code'])).toBe('generique');
  });
});
