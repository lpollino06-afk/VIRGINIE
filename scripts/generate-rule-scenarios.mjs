// Génère les scénarios de test des 163 règles dans fixtures/nouveau/regles/ (données FICTIVES).
//
// Pour chaque règle R : un patient « R+ » dont les lignes doivent déclencher R, et un patient « R- »
// dont les lignes ne doivent pas la déclencher. La vérité est donnée par le legacy lui-même
// (npm run parity) ; le test « couverture des règles » vérifie ensuite + et − pour chaque règle.
//
// Usage : node scripts/generate-rule-scenarios.mjs   (puis npm run parity)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'fixtures', 'nouveau', 'regles');
mkdirSync(outDir, { recursive: true });

/** NIR fictif avec clé valide. */
const nir = (s, yy, mm) => {
  const b = `${s}${yy}${mm}75056123`;
  return b + String(97 - Number(BigInt(b) % 97n)).padStart(2, '0');
};
const NIR80 = nir(1, '80', '03'); // cohérent avec la date de naissance par défaut (10/03/1980)

const COLS = {
  date: 'date_acte',
  fact: 'date_de_facture',
  heure: 'heure',
  ps: 'praticien',
  spe: 'specialite',
  pat: 'n_dossier_patient',
  nom: 'nom',
  ddn: 'date_naissance',
  nir: 'nir',
  nature: 'nature',
  nf: 'n_facture',
  na: 'n_avoir',
  tf: 'type_facture',
  mf: 'mode_facture',
  amoFin: 'fin_droits_amo',
  amc: 'nom_amc',
  amcNum: 'n_adherent_amc',
  amcFin: 'fin_droits_amc',
  tp: 'tiers_payant',
  code: 'code_acte',
  lib: 'libelle',
  coef: 'coefficient',
  pu: 'prix_unitaire',
  dents: 'dents',
  mods: 'modificateurs',
  assoc: 'association',
  mt: 'honoraire_facture',
  base: 'brss_facture',
  dep: 'depassement',
  motif: 'motif_de_depassement',
  nr: 'nr',
  cpt: 'code_comptable',
  pAmo: 'part_ro',
  pAmc: 'part_rc',
  pPat: 'part_patient',
  ap: 'date_ap',
  deb: 'debut_odf',
  sem: 'semestre',
  denture: 'denture',
  chir: 'pre_chirurgie',
  devis: 'devis',
  consent: 'consentement',
  cr: 'compte_rendu',
  regule: 'regule',
  handicap: 'handicap',
  just: 'justification',
};
const VARIANTS = {
  complet: Object.keys(COLS),
  minimal: [
    'date',
    'ps',
    'spe',
    'pat',
    'ddn',
    'nir',
    'code',
    'coef',
    'dents',
    'mt',
    'base',
    'nf',
    'nature',
    'lib',
  ],
  'sans-base': [
    'date',
    'ps',
    'spe',
    'pat',
    'ddn',
    'nir',
    'code',
    'coef',
    'dents',
    'mt',
    'nf',
    'nature',
    'lib',
  ],
};

/** Ligne par défaut d'un patient de cas, complétée par `o`. */
const L = (o = {}) => o;
/** Un cas : patient (« R+ » / « R- »), ses lignes du jour et, si besoin, ses lignes passées. */
const C = (pat, rows, past = []) => ({ pat, rows, past });
const fill = (pat, o) => ({
  date: '04/12/2026',
  ps: `Dr ${pat}`,
  pat,
  ddn: '10/03/1980',
  nir: NIR80,
  nf: `F${pat}`,
  nature: 'F',
  ...o,
});
const days = (from, n, step = 1) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(
      Date.UTC(
        ...from
          .split('/')
          .reverse()
          .map((x, j) => (j === 1 ? Number(x) - 1 : Number(x))),
      ) +
        i * step * 864e5,
    );
    return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  });

// --------------------------------------------------------------------------------------------
const SCENARIOS = {
  facturation: {
    variant: 'complet',
    cases: [
      C('F1+', [
        L({ code: 'C', mt: '25', nf: 'A1' }),
        L({ code: 'C', mt: '-25', nf: 'A1', nature: 'A', na: 'AV1' }),
      ]),
      C('F1-', [L({ code: 'C', mt: '25' })]),
      C('F2+', [L({ code: 'C', mt: '-25', nf: 'X9', nature: 'A', na: 'AV2' })]),
      C('F2-', [
        L({ code: 'C', mt: '25', nf: 'A2' }),
        L({ code: 'C', mt: '-25', nf: 'A2', nature: 'A', na: 'AV3' }),
      ]),
      C('F3+', [
        L({ code: 'C', mt: '25', nf: 'B1', date: '03/12/2026', ps: 'Dr F3A' }),
        L({ code: 'C', mt: '-25', nf: 'B1', nature: 'A', date: '03/12/2026', ps: 'Dr F3A' }),
        L({ code: 'C', mt: '25', nf: 'B2', ps: 'Dr F3B' }),
      ]),
      C('F3-', [
        L({ code: 'C', mt: '25', nf: 'B3', ps: 'Dr F3C' }),
        L({ code: 'C', mt: '-25', nf: 'B3', nature: 'A', ps: 'Dr F3C' }),
        L({ code: 'C', mt: '25', nf: 'B4', ps: 'Dr F3C' }),
      ]),
      C('F4+', [
        L({ code: 'HBMD038', dents: '16', nf: 'Q1' }),
        L({ code: 'HBMD038', dents: '16', nf: 'Q2' }),
      ]),
      C('F4-', [
        L({ code: 'HBMD038', dents: '16', nf: 'Q3' }),
        L({ code: 'HBMD038', dents: '26', nf: 'Q4' }),
      ]),
      C('F5+', [L({ code: 'C', tf: 'FSE', mf: 'Dégradé' })]),
      C('F5-', [L({ code: 'C', tf: 'FSE', mf: 'Sécurisé' })]),
      C('F6+', [L({ code: 'C', date: '01/12/2026', fact: '15/12/2026' })]),
      C('F6-', [L({ code: 'C', date: '01/12/2026', fact: '03/12/2026' })]),
      C('F7+', [L({ code: 'C', date: '01/01/2024', fact: '04/12/2026' })]),
      C('F7-', [L({ code: 'C', date: '01/12/2026', fact: '04/12/2026' })]),
    ],
  },

  administratif: {
    variant: 'complet',
    cases: [
      C('A1+', [L({ code: '' })]),
      C('A1-', [L({ code: 'C' })]),
      C('A2+', [L({ code: 'C', nir: '123' })]),
      C('A2-', [L({ code: 'C' })]),
      C('A3+', [L({ code: 'C', ddn: '' })]),
      C('A3-', [L({ code: 'C' })]),
      C('A4+', [L({ code: 'C', ddn: '10/03/1990' })]),
      C('A4-', [L({ code: 'C' })]),
    ],
  },

  mutuelle: {
    variant: 'complet',
    cases: [
      C('M1+', [L({ code: 'C', amoFin: '01/01/2026' })]),
      C('M1-', [L({ code: 'C', amoFin: '31/12/2027' })]),
      C('M2+', [L({ code: 'C', tp: 'AMO+AMC', pAmc: '10' })]),
      C('M2-', [L({ code: 'C', tp: 'AMO+AMC', amc: 'MUTUELLE X', amcNum: '123' })]),
      C('M5+', [L({ code: 'C', tp: 'AMO+AMC', amc: 'MUTUELLE X' })]),
      C('M5-', [L({ code: 'C', tp: 'AMO+AMC', amc: 'MUTUELLE X', amcNum: '123' })]),
      C('M3+', [L({ code: 'C', tp: 'AMO+AMC', amc: 'MUTUELLE X', amcNum: '1', amcFin: '01/06/2026' })]),
      C('M3-', [L({ code: 'C', tp: 'AMO+AMC', amc: 'MUTUELLE X', amcNum: '1', amcFin: '31/12/2027' })]),
      C('M4+', [L({ code: 'C', mt: '30', pAmo: '10', pAmc: '10', pPat: '5' })]),
      C('M4-', [L({ code: 'C', mt: '30', pAmo: '10', pAmc: '10', pPat: '10' })]),
      C('C1+', [L({ code: 'C', mt: '30', amc: 'C2S', pPat: '5' })]),
      C('C1-', [L({ code: 'C', mt: '30', amc: 'C2S', pPat: '0' })]),
      C('C8+', [L({ code: 'FDO', mt: '100', amc: 'C2S' })]),
      C('C8-', [
        L({ code: 'TO', coef: '90', mt: '193.5', amc: 'C2S', ddn: '10/03/2014' }),
        L({ code: 'FDO', mt: '100', amc: 'C2S', ddn: '10/03/2014' }),
      ]),
      C('C2+', [L({ code: 'HBMD038', dents: '16', mt: '80', base: '68.12', dep: '11.88', amc: 'C2S' })]),
      C('C2-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12', dep: '0', amc: 'C2S' })]),
      C('C3+', [
        L({ code: 'HBQK002', dents: '16', mt: '25', base: '20', dep: '5', cpt: 'ORTHO', amc: 'C2S' }),
      ]),
      C('C3-', [
        L({ code: 'HBQK002', dents: '16', mt: '20', base: '20', dep: '0', cpt: 'ORTHO', amc: 'C2S' }),
      ]),
      C('C4+', [L({ code: 'HBMD038', dents: '16', mt: '78.12', base: '68.12', dep: '10' })]),
      C('C4-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12', dep: '0' })]),
      C('C5+', [L({ code: 'HBLD031', dents: '14', mt: '1200', base: '182.75', amc: 'C2S' })]),
      C('C5-', [L({ code: 'HBLD031', dents: '14', mt: '900', base: '182.75', amc: 'C2S' })]),
      C('C6+', [L({ code: 'TO', coef: '90', mt: '500', base: '193.5', amc: 'C2S', ddn: '10/03/2014' })]),
      C('C6-', [L({ code: 'TO', coef: '90', mt: '193.5', base: '193.5', amc: 'C2S', ddn: '10/03/2014' })]),
      C('C7+', [L({ code: 'TO', coef: '90', mt: '400', base: '193.5', amc: 'C2S', ddn: '10/03/2014' })]),
      C('C7-', [L({ code: 'TO', coef: '90', mt: '300', base: '193.5', amc: 'C2S', ddn: '10/03/2014' })]),
    ],
  },

  nomenclature: {
    variant: 'complet',
    cases: [
      C('N1+', [L({ code: 'XYZ' })]),
      C('N1-', [L({ code: 'C' })]),
      C('N16+', [L({ code: 'AMI', coef: '99', spe: 'INF' })]),
      C('N16-', [L({ code: 'AMI', coef: '1', spe: 'INF' })]),
      C('N17+', [L({ code: 'Z', coef: '999' })]),
      C('N17-', [L({ code: 'Z', coef: '15' })]),
      C('N2+', [L({ code: 'CD', spe: 'MG' })]),
      C('N2-', [L({ code: 'CD', spe: 'OMNI' })]),
      C('N3+', [L({ code: 'HBMD038' })]),
      C('N3-', [L({ code: 'HBMD038', dents: '16' })]),
      C('N4+', [L({ code: 'HBMD038', dents: '16', mods: 'X' })]),
      C('N4-', [L({ code: 'HBMD038', dents: '16' })]),
      C('N10+', [L({ code: 'C', mods: 'F' })]),
      C('N10-', [L({ code: 'HBMD038', dents: '16' })]),
      C('N5+', [L({ code: 'HBMD038', dents: '16', mods: 'N' })]),
      C('N5-', [L({ code: 'HBMD038', dents: '16', mods: 'N', ddn: '10/03/2016' })]),
      C('N6+', [L({ code: 'HBMD038', dents: '16', mods: '9' })]),
      C('N6-', [L({ code: 'HBMD038', dents: '16', mods: '9', ddn: '10/03/2006' })]),
      C('N7+', [L({ code: 'HBQK002', dents: '16', mods: 'E' })]),
      C('N7-', [L({ code: 'HBQK002', dents: '16', mods: 'E', ddn: '10/03/2023' })]),
      C('N8+', [
        L({ code: 'HBMD038', dents: '16', mods: 'U', heure: '22:00' }),
        L({ code: 'HBMD038', dents: '26', mods: 'F' }),
      ]),
      C('N8-', [L({ code: 'HBMD038', dents: '16', mods: 'U', heure: '22:00' })]),
      C('N9+', [L({ code: 'HBMD038', dents: '16', mods: 'U', heure: '10:00' })]),
      C('N9-', [L({ code: 'HBMD038', dents: '16', mods: 'U', heure: '22:00' })]),
      C('N11+', [L({ code: 'HBGD036', dents: '46', mods: 'K', spe: 'OMNI' })]),
      C('N11-', [L({ code: 'HBGD036', dents: '46', mods: 'K', spe: 'CO' })]),
      C('N12+', [L({ code: 'ZZZZ999' })]),
      C('N12-', [L({ code: 'HBMD038', dents: '16' })]),
      C('N13+', [L({ code: 'HBMD038', dents: '16', mods: 'U', heure: '22:00' })]),
      C('N13-', [L({ code: 'HBMD038', dents: '16', mods: 'N', ddn: '10/03/2016' })]),
      C('N14+', [L({ code: 'HBMD038', dents: '16', mt: '50', base: '50' })]),
      C('N14-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12' })]),
      C('N18+', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '0', nr: '1' })]),
      C('N18-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12', nr: '0' })]),
      C('N20+', [L({ code: 'BANP003', mt: '41.8', base: '0', nr: '1' })]),
      C('N20-', [L({ code: 'BANP003', mt: '41.8', base: '41.8', nr: '0' })]),
      C('N19+', [L({ code: 'HBMD038', dents: '16', mt: '78.82', base: '78.82' })]),
      C('N19-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12' })]),
      C('N21+', [L({ code: 'HBGD036', dents: '46', mods: '9', ddn: '10/03/2006' })]),
      C('N21-', [L({ code: 'HBMD038', dents: '16', mods: '9', ddn: '10/03/2006' })]),
      C('N22+', [L({ code: 'HBLD425', dents: '11 12 13' })]),
      C('N22-', [L({ code: 'HBLD634', dents: '14' })]),
      C('NT1+', [L({ code: 'G', spe: 'MG', mt: '25', base: '25' })]),
      C('NT1-', [L({ code: 'G', spe: 'MG', mt: '30', base: '30' })]),
      C('N15+', [
        L({ code: 'CD', ps: 'Dr N15 mixte' }),
        L({ code: 'CSD', ps: 'Dr N15 mixte', date: '03/12/2026' }),
      ]),
      C('N15-', [
        L({ code: 'CD', ps: 'Dr N15 omni' }),
        L({ code: 'CD', ps: 'Dr N15 omni', date: '03/12/2026' }),
      ]),
    ],
  },

  'nomenclature-sans-base': {
    variant: 'sans-base',
    cases: [
      C('NT2+', [L({ code: 'G', spe: 'MG', mt: '25' })]),
      C('NT2-', [L({ code: 'G', spe: 'MG', mt: '30' })]),
    ],
  },

  associations: {
    variant: 'complet',
    cases: [
      C('S1+', [L({ code: 'C' }), L({ code: 'HBMD038', dents: '16' })]),
      C('S1-', [L({ code: 'C' })]),
      C('S2+', [L({ code: 'HBMD038', dents: '16', assoc: '1' }), L({ code: 'HBMD038', dents: '26' })]),
      C('S2-', [
        L({ code: 'HBMD038', dents: '16', assoc: '1' }),
        L({ code: 'HBMD038', dents: '26', assoc: '2' }),
      ]),
      C('S3+', [L({ code: 'HBMD038', dents: '16', assoc: '9' })]),
      C('S3-', [L({ code: 'HBMD038', dents: '16', assoc: '1' })]),
      C('S4+', [L({ code: 'HBMD038', dents: '16', assoc: '5' })]),
      C('S4-', [L({ code: 'HBMD038', dents: '16', assoc: '5', just: 'O' })]),
      C('S5+', [
        L({ code: 'HBMD038', dents: '16' }),
        L({ code: 'HBMD038', dents: '26' }),
        L({ code: 'K', coef: '10' }),
      ]),
      C('S5-', [L({ code: 'HBMD038', dents: '16' }), L({ code: 'K', coef: '10' })]),
      C('S6+', [L({ code: 'HBMD038', dents: '16' }), L({ code: 'HBMD038', dents: '16' })]),
      C('S6-', [L({ code: 'HBMD038', dents: '16' }), L({ code: 'HBMD038', dents: '26' })]),
      C('S7+', [L({ code: 'SNP', regule: 'O' }), L({ code: 'HBGD036', dents: '46' })]),
      C('S7-', [L({ code: 'SNP', regule: 'O' })]),
      C('S8+', [L({ code: 'SNP' })]),
      C('S8-', [L({ code: 'SNP', regule: 'O' })]),
      C(
        'S9+',
        days('30/11/2026', 11, 0.4).map((d) => L({ code: 'SNP', regule: 'O', date: d })),
      ),
      C(
        'S9-',
        days('30/11/2026', 10, 0.4).map((d) => L({ code: 'SNP', regule: 'O', date: d })),
      ),
      C('S10+', [L({ code: 'CXD' })]),
      C('S10-', [L({ code: 'CXD', handicap: 'O' })]),
      C('S11-', [L({ code: 'HBJD001', mt: '28.92', base: '28.92' })]),
      C('S12+', [
        L({ code: 'HBJD001', date: '01/08/2026' }),
        L({ code: 'HBJD001', date: '01/10/2026' }),
        L({ code: 'HBJD001' }),
      ]),
      C('S12-', [L({ code: 'HBJD001', date: '01/08/2026' }), L({ code: 'HBJD001' })]),
      C('DA1+', [L({ code: 'HBMD038', dents: '16', mt: '34.06', base: '34.06' })]),
      C('DA1-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12' })]),
      C('DA2+', [
        L({ code: 'HBJD001', mt: '28.92', base: '28.92' }),
        L({ code: 'HBJD001', mt: '28.92', base: '28.92', nf: 'FDA2b' }),
      ]),
      C('DA2-', [
        L({ code: 'HBJD001', mt: '28.92', base: '28.92' }),
        L({ code: 'HBJD001', mt: '14.46', base: '14.46', nf: 'FDA2c' }),
      ]),
      C('DA3+', [
        L({ code: 'MZHH003', mt: '76.8', base: '76.8' }),
        L({ code: 'MEQC001', mt: '184.75', base: '184.75' }),
      ]),
      C('DA3-', [
        L({ code: 'MZHH003', mt: '76.8', base: '76.8' }),
        L({ code: 'MEQC001', mt: '92.38', base: '92.38' }),
      ]),
      C('CH1+', [
        L({ code: 'MZHH003', mt: '76.8', base: '76.8' }),
        L({ code: 'MEQC001', mt: '138.56', base: '138.56' }),
        L({ code: 'MEQC002', mt: '107.9', base: '107.9' }),
      ]),
      C('CH1-', [
        L({ code: 'MZHH003', mt: '76.8', base: '76.8' }),
        L({ code: 'MEQC001', mt: '92.38', base: '92.38' }),
      ]),
      C('DA4+', [
        L({ code: 'HBQK389', dents: '36', mt: '7.98', base: '7.98' }),
        L({ code: 'HBFD033', dents: '36', mt: '41.6', base: '41.6' }),
      ]),
      C('DA4-', [
        L({ code: 'HBQK389', dents: '36', mt: '7.98', base: '7.98' }),
        L({ code: 'HBFD033', dents: '46', mt: '41.6', base: '41.6' }),
      ]),
      C('DA5+', [L({ code: 'GELE001' })]),
      C('DA5-', [L({ code: 'AALA002', mt: '280.66', base: '280.66' }), L({ code: 'GELE001' })]),
      C('DA6+', [L({ code: 'HBBD005', dents: '11', mt: '26.03', base: '26.03' })]),
      C('DA6-', [L({ code: 'HBBD005', dents: '36', mt: '26.03', base: '26.03', ddn: '10/03/2014' })]),
      C('DA7+', [
        L({ code: 'HBMD038', dents: '16', assoc: '4' }),
        L({ code: 'HBMD038', dents: '26', assoc: '1' }),
      ]),
      C('DA7-', [
        L({ code: 'HBMD038', dents: '16', assoc: '4' }),
        L({ code: 'HBMD038', dents: '26', assoc: '4' }),
      ]),
      C('IC1+', [L({ code: 'BHQP002', ps: 'Dr IC1a' }), L({ code: 'BZQP003', ps: 'Dr IC1b' })]),
      C('IC1-', [L({ code: 'BHQP002' })]),
      C('IC2+', [
        L({ code: 'DZQM006', mt: '96.25', base: '96.25' }),
        L({ code: 'DEQP003', mt: '14.77', base: '14.77' }),
      ]),
      C('IC2-', [L({ code: 'DZQM006', mt: '96.25', base: '96.25' })]),
      C('IC3+', [L({ code: 'HBQK002', dents: '36' }), L({ code: 'LBLD015', dents: '36' })]),
      C('IC3-', [L({ code: 'HBQK002', dents: '36' }), L({ code: 'HBMD038', dents: '36' })]),
      C('IC4+', [
        L({ code: 'LAQK001', ddn: '10/03/2009' }),
        L({ code: 'TO', coef: '15', ddn: '10/03/2009' }),
      ]),
      C('IC4-', [
        L({ code: 'LAQK001', ddn: '10/03/2014' }),
        L({ code: 'TO', coef: '15', ddn: '10/03/2014' }),
      ]),
      C('IC5+', [L({ code: 'YYYY044' }), L({ code: 'MZHH003', mt: '76.8', base: '76.8' })]),
      C('IC5-', [L({ code: 'YYYY044' })]),
      C('V1+', [L({ code: 'HBLD045', dents: '01 02', mt: '25', base: '25' })]),
      C('V1-', [L({ code: 'HBLD045', dents: '01 02', mt: '25', base: '25', ddn: '10/03/2016' })]),
      C(
        'V2+',
        ['01/02/2026', '01/06/2026', '04/12/2026'].map((d) =>
          L({ code: 'HBLD045', dents: '01 02', date: d, ddn: '10/03/2016' }),
        ),
      ),
      C(
        'V2-',
        ['01/06/2026', '04/12/2026'].map((d) =>
          L({ code: 'HBLD045', dents: '01 02', date: d, ddn: '10/03/2016' }),
        ),
      ),
    ],
  },

  medical: {
    variant: 'complet',
    cases: [
      C('MD1+', [L({ code: 'CS', spe: 'CARDIO', dep: '5' }), L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MD1-', [L({ code: 'CS', spe: 'CARDIO' }), L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MC1+', [L({ code: 'G', spe: 'MG' }), L({ code: 'MCS', spe: 'MG' })]),
      C('MC1-', [L({ code: 'CS', spe: 'CARDIO' }), L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MC2+', [L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MC2-', [L({ code: 'CS', spe: 'CARDIO' }), L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MC3+', [
        L({ code: 'CS', spe: 'CARDIO' }),
        L({ code: 'MCS', spe: 'CARDIO' }),
        L({ code: 'MCS', spe: 'CARDIO' }),
      ]),
      C('MC3-', [L({ code: 'CS', spe: 'CARDIO' }), L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MC4+', [L({ code: 'APC', spe: 'NEURO' }), L({ code: 'MCS', spe: 'NEURO' })]),
      C('MC4-', [L({ code: 'CS', spe: 'NEURO' }), L({ code: 'MCS', spe: 'NEURO' })]),
      C('MD2+', [L({ code: 'TC', spe: 'MG', heure: '21:00' }), L({ code: 'MN', spe: 'MG', heure: '21:00' })]),
      C('MD2-', [L({ code: 'TC', spe: 'MG' })]),
      C('MD3+', [L({ code: 'MU', spe: 'MG', heure: '21:00' }), L({ code: 'MN', spe: 'MG', heure: '21:00' })]),
      C('MD3-', [L({ code: 'MU', spe: 'MG' })]),
      C('MD4+', [L({ code: 'MN', spe: 'MG', heure: '10:00' })]),
      C('MD4-', [L({ code: 'MN', spe: 'MG', heure: '21:00' })]),
      C('MD5+', [L({ code: 'MHP', spe: 'MG' }), L({ code: 'MN', spe: 'MG', heure: '21:00' })]),
      C('MD5-', [L({ code: 'MHP', spe: 'MG' })]),
      C('MD6+', [L({ code: 'TE2', spe: 'MG' }), L({ code: 'C', spe: 'MG' })]),
      C('MD6-', [L({ code: 'TE2', spe: 'MG' })]),
      C(
        'MD7+',
        ['01/02/2026', '01/04/2026', '01/06/2026', '01/09/2026', '04/12/2026'].map((d) =>
          L({ code: 'TE2', spe: 'MG', date: d }),
        ),
      ),
      C(
        'MD7-',
        ['01/04/2026', '01/06/2026', '01/09/2026', '04/12/2026'].map((d) =>
          L({ code: 'TE2', spe: 'MG', date: d }),
        ),
      ),
      C('MD8+', [L({ code: 'MEG', spe: 'MG' })]),
      C('MD8-', [L({ code: 'MEG', spe: 'MG', ddn: '10/03/2023' })]),
      C('MD9+', [
        L({ code: 'GL1', spe: 'MG', date: '01/03/2026', ddn: '10/03/1940' }),
        L({ code: 'GL1', spe: 'MG', ddn: '10/03/1940' }),
      ]),
      C('MD9-', [L({ code: 'GL1', spe: 'MG', ddn: '10/03/1940' })]),
      C('MD10+', [L({ code: 'APC', spe: 'NEURO', date: '01/10/2026' }), L({ code: 'APC', spe: 'NEURO' })]),
      C('MD10-', [L({ code: 'APC', spe: 'NEURO', date: '01/01/2026' }), L({ code: 'APC', spe: 'NEURO' })]),
      C('MD11+', [L({ code: 'G', spe: 'MG', mt: '40', base: '30', dep: '10' })]),
      C('MD11-', [L({ code: 'G', spe: 'MG', mt: '30', base: '30', dep: '0' })]),
      C(
        'MD12+',
        days('16/11/2026', 10).map((d, i) => L({ code: i < 3 ? 'TC' : 'C', spe: 'MG', date: d })),
      ),
      C(
        'MD12-',
        days('16/11/2026', 10).map((d, i) => L({ code: i < 1 ? 'TC' : 'C', spe: 'MG', date: d })),
      ),
      C('MD13+', [
        L({ code: 'CSC', spe: 'CARDIO' }),
        L({ code: 'DEQP003', spe: 'CARDIO', mt: '14.77', base: '14.77' }),
      ]),
      C('MD13-', [L({ code: 'CSC', spe: 'CARDIO' })]),
      C('MD14+', [
        L({ code: 'C', spe: 'MG' }),
        L({ code: 'QZHA001', spe: 'MG', pu: '21.43', mt: '21.43', base: '21.43' }),
      ]),
      C('MD14-', [
        L({ code: 'C', spe: 'MG' }),
        L({ code: 'QZHA001', spe: 'MG', pu: '21.43', mt: '10.72', base: '10.72' }),
      ]),
      C('MD15+', [
        L({ code: 'C', spe: 'MG', ddn: '10/03/1996' }),
        L({ code: 'GLQP012', spe: 'MG', ddn: '10/03/1996' }),
      ]),
      C('MD15-', [L({ code: 'C', spe: 'MG' }), L({ code: 'GLQP012', spe: 'MG' })]),
      C('MD16+', [L({ code: 'C', spe: 'MG' }), L({ code: 'KCQM001', spe: 'MG' })]),
      C('MD16-', [L({ code: 'C', spe: 'ENDOC' }), L({ code: 'KCQM001', spe: 'ENDOC' })]),
      C('MD17+', [
        L({ code: 'COE', spe: 'PED', ddn: '10/03/2026' }),
        L({ code: 'MEG', spe: 'PED', ddn: '10/03/2026' }),
      ]),
      C('MD17-', [L({ code: 'COE', spe: 'PED', ddn: '10/03/2026' })]),
      C('MD18+', [L({ code: 'COD', spe: 'PED', ddn: '10/03/2026' })]),
      C('MD18-', [L({ code: 'COD', spe: 'MG', ddn: '10/03/2026' })]),
      C('MD19+', [
        L({ code: 'CCP', spe: 'MG', date: '01/03/2026', ddn: '10/03/2001' }),
        L({ code: 'CCP', spe: 'MG', ddn: '10/03/2001' }),
      ]),
      C('MD19-', [L({ code: 'CCP', spe: 'MG', ddn: '10/03/2001' })]),
      C('MD20+', [L({ code: 'CCX', spe: 'CARDIO' }), L({ code: 'MCS', spe: 'CARDIO' })]),
      C('MD20-', [L({ code: 'CCX', spe: 'CARDIO' })]),
      C('MD21+', [L({ code: 'CS', spe: 'CARDIO' }), L({ code: 'MCC', spe: 'CARDIO' })]),
      C('MD21-', [L({ code: 'CSC', spe: 'CARDIO' }), L({ code: 'MCC', spe: 'CARDIO' })]),
      C('MD22+', [L({ code: 'CNPSY', spe: 'MG' })]),
      C('MD22-', [L({ code: 'CNPSY', spe: 'PSY' })]),
      C('MD23+', [L({ code: 'CDE', spe: 'MG' })]),
      C('MD23-', [L({ code: 'CDE', spe: 'DERM' })]),
      C('OP1+', [
        L({ code: 'AMY', coef: '8.5', spe: 'ORTHOPT' }),
        L({ code: 'CS', spe: 'OPHTA', ps: 'Dr OP1 ophta' }),
      ]),
      C('OP1-', [L({ code: 'AMY', coef: '8.5', spe: 'ORTHOPT' })]),
      C('OP2+', [
        L({ code: 'RNO', spe: 'OPHTA', ddn: '10/03/1990' }),
        L({ code: 'CS', spe: 'OPHTA', ddn: '10/03/1990' }),
      ]),
      C('OP2-', [L({ code: 'RNO', spe: 'OPHTA', ddn: '10/03/1990' })]),
      C('OP3+', [
        L({ code: 'RNO', spe: 'OPHTA', date: '01/03/2026', ddn: '10/03/1990' }),
        L({ code: 'RNO', spe: 'OPHTA', ddn: '10/03/1990' }),
      ]),
      C('OP3-', [L({ code: 'RNO', spe: 'OPHTA', ddn: '10/03/1990' })]),
    ],
  },

  imagerie: {
    variant: 'complet',
    cases: [
      C('IM1+', [
        L({ code: 'ZCQM006', mt: '54.02', base: '54.02' }),
        L({ code: 'HLQM001', mt: '52.45', base: '52.45' }),
      ]),
      C('IM1-', [L({ code: 'ZCQM006', mt: '54.02', base: '54.02' })]),
      C('IM2+', [L({ code: 'YYYY028', mt: '34.97', base: '34.97' })]),
      C('IM2-', [
        L({ code: 'YYYY028', mt: '34.97', base: '34.97' }),
        L({ code: 'AJLJ001', mt: '64.88', base: '64.88' }),
      ]),
      C('IM3+', [
        L({ code: 'ACQK001', mt: '25.27', base: '25.27' }),
        L({ code: 'ACQH003', mt: '25.27', base: '25.27' }),
      ]),
      C('IM3-', [L({ code: 'ACQK001', mt: '25.27', base: '25.27' })]),
      C('IM4+', [L({ code: 'ACQN001', mt: '69', base: '69' }), L({ code: 'ACQJ002', mt: '69', base: '69' })]),
      C('IM4-', [L({ code: 'ACQN001', mt: '69', base: '69' })]),
      C('IM5+', [
        L({ code: 'GAQE001', mt: '32', base: '32' }),
        L({ code: 'GCQE001', mt: '28.8', base: '28.8' }),
      ]),
      C('IM5-', [L({ code: 'GAQE001', mt: '32', base: '32' })]),
      C('IM6+', [
        L({ code: 'AEQH002', mt: '106.4', base: '106.4' }),
        L({ code: 'AEQH001', mt: '106.4', base: '106.4' }),
        L({ code: 'BBQH001', mt: '39.9', base: '39.9' }),
      ]),
      C('IM6-', [
        L({ code: 'AEQH002', mt: '106.4', base: '106.4' }),
        L({ code: 'AEQH001', mt: '106.4', base: '106.4' }),
      ]),
      C('IM7+', [
        L({ code: 'ACQL007', mt: '274.25', base: '274.25' }),
        L({ code: 'ACQL005', mt: '327.3', base: '327.3' }),
        L({ code: 'ACQL008', mt: '274.25', base: '274.25' }),
      ]),
      C('IM7-', [
        L({ code: 'ACQL007', mt: '274.25', base: '274.25' }),
        L({ code: 'ACQL005', mt: '327.3', base: '327.3' }),
      ]),
      C('IM8+', [
        L({ code: 'YYYY105', mt: '13.45', base: '13.45' }),
        L({ code: 'YYYY110', mt: '23.17', base: '23.17' }),
        L({ code: 'YYYY120', mt: '27.81', base: '27.81' }),
      ]),
      C('IM8-', [
        L({ code: 'YYYY105', mt: '13.45', base: '13.45' }),
        L({ code: 'YYYY110', mt: '23.17', base: '23.17' }),
      ]),
      C('IM9+', [L({ code: 'AHQB027', mt: '25.92', base: '25.92' })]),
      C('IM9-', [L({ code: 'AHQB027', mt: '51.84', base: '51.84' })]),
      C('AN1+', [L({ code: 'ZZLP025' }), L({ code: 'MZHH003', mt: '76.8', base: '76.8' })]),
      C('AN1-', [L({ code: 'ZZLP025' })]),
    ],
  },

  paramedical: {
    variant: 'complet',
    cases: [
      C('PM1+', [L({ code: 'AMI', coef: '1', spe: 'KINE' })]),
      C('PM1-', [L({ code: 'AMI', coef: '1', spe: 'INF' })]),
      C('PM2+', [L({ code: 'AIS', coef: '3', spe: 'INF' })]),
      C('PM2-', [L({ code: 'AMI', coef: '1', spe: 'INF' })]),
      C('PM3+', [
        L({ code: 'AMI', coef: '1', spe: 'INF' }),
        L({ code: 'AMI', coef: '2', spe: 'INF' }),
        L({ code: 'AMX', coef: '1', spe: 'INF' }),
      ]),
      C('PM3-', [L({ code: 'AMI', coef: '1', spe: 'INF' })]),
      C('PM4+', [L({ code: 'AMK', coef: '7.5', spe: 'KINE' }), L({ code: 'AMK', coef: '9.5', spe: 'KINE' })]),
      C('PM4-', [L({ code: 'AMK', coef: '7.5', spe: 'KINE' })]),
      C('PM5+', [
        L({ code: 'AMO', coef: '10', spe: 'ORTHOPHO' }),
        L({ code: 'TMO', coef: '10', spe: 'ORTHOPHO' }),
      ]),
      C('PM5-', [L({ code: 'AMO', coef: '10', spe: 'ORTHOPHO' })]),
      C('PM6+', [L({ code: 'MAU', spe: 'INF' }), L({ code: 'AMI', coef: '2', spe: 'INF' })]),
      C('PM6-', [L({ code: 'MAU', spe: 'INF' }), L({ code: 'AMI', coef: '1', spe: 'INF' })]),
      C('PM7+', [L({ code: 'MCI', spe: 'INF' }), L({ code: 'MCI', spe: 'INF', nf: 'FPM7b' })]),
      C('PM7-', [L({ code: 'MCI', spe: 'INF' })]),
      C('PM8+', [L({ code: 'AMI', coef: '1', spe: 'INF' }), L({ code: 'BSA', spe: 'INF' })]),
      C('PM8-', [
        L({ code: 'AMI', coef: '1', spe: 'INF' }),
        L({ code: 'BSA', spe: 'INF' }),
        L({ code: 'MIR', spe: 'INF' }),
      ]),
      C(
        'PM9+',
        days('30/11/2026', 21, 0.2).map((d) => L({ code: 'MIR', spe: 'INF', date: d })),
      ),
      C(
        'PM9-',
        days('30/11/2026', 20, 0.2).map((d) => L({ code: 'MIR', spe: 'INF', date: d })),
      ),
      C('PM10+', [L({ code: 'AMP', coef: '31.7', spe: 'PODO' }), L({ code: 'POD', spe: 'PODO' })]),
      C('PM10-', [L({ code: 'AMP', coef: '31.7', spe: 'PODO' })]),
      C(
        'PM11+',
        days('01/11/2026', 5, 7).map((d) => L({ code: 'AMP', coef: '31.7', spe: 'PODO', date: d })),
      ),
      C(
        'PM11-',
        days('01/11/2026', 4, 7).map((d) => L({ code: 'AMP', coef: '31.7', spe: 'PODO', date: d })),
      ),
      C('PM12+', [L({ code: 'C', spe: 'SF' }), L({ code: 'SF', coef: '7.5', spe: 'SF' })]),
      C('PM12-', [L({ code: 'C', spe: 'SF' })]),
      C('PM13+', [L({ code: 'MIP', spe: 'INF' })]),
      C('PM13-', [L({ code: 'MIP', spe: 'INF', ddn: '10/03/1940' })]),
      C(
        'PK1+',
        days('01/01/2026', 31, 10).map((d) => L({ code: 'AMK', coef: '8', spe: 'KINE', date: d })),
      ),
      C(
        'PK1-',
        days('01/01/2026', 30, 10).map((d) => L({ code: 'AMK', coef: '8', spe: 'KINE', date: d })),
      ),
      C(
        'PO1+',
        days('01/01/2026', 51, 6).map((d) => L({ code: 'AMO', coef: '10', spe: 'ORTHOPHO', date: d })),
      ),
      C(
        'PO1-',
        days('01/01/2026', 50, 6).map((d) => L({ code: 'AMO', coef: '10', spe: 'ORTHOPHO', date: d })),
      ),
    ],
  },

  odf: {
    variant: 'complet',
    cases: [
      C('O10+', [
        L({ code: 'TO', coef: '33', ddn: '10/03/2014', spe: 'ODF', ap: '01/09/2026', deb: '01/10/2026' }),
      ]),
      C('O10-', [
        L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', ap: '01/09/2026', deb: '01/10/2026' }),
      ]),
      C('O1+', [L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', deb: '01/10/2026' })]),
      C('O1-', [
        L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', ap: '01/09/2026', deb: '01/10/2026' }),
      ]),
      C('O9+', [L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', ap: '01/09/2026' })]),
      C('O9-', [
        L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', ap: '01/09/2026', deb: '01/10/2026' }),
      ]),
      C('O2+', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2008',
          spe: 'ODF',
          ap: '01/05/2025',
          deb: '01/06/2025',
          sem: '4',
        }),
      ]),
      C('O2-', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/09/2026',
          deb: '01/10/2026',
          sem: '1',
        }),
      ]),
      C('O11+', [L({ code: 'TO', coef: '90', ddn: '01/10/2009', spe: 'ODF', ap: '01/05/2026', sem: '2' })]),
      C('O11-', [L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', ap: '01/05/2026', sem: '2' })]),
      C('O12+', [L({ code: 'TO', coef: '90', ddn: '10/03/2008', spe: 'ODF', ap: '01/09/2026' })]),
      C('O12-', [L({ code: 'TO', coef: '90', ddn: '10/03/2014', spe: 'ODF', ap: '01/09/2026' })]),
      C('O8+', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2005',
          spe: 'ODF',
          ap: '01/05/2025',
          deb: '01/06/2025',
          sem: '2',
          chir: 'O',
        }),
      ]),
      C('O8-', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2005',
          spe: 'ODF',
          ap: '01/05/2026',
          deb: '01/06/2026',
          sem: '1',
          chir: 'O',
        }),
      ]),
      C('O3+', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/01/2026',
          deb: '01/09/2026',
          sem: '1',
        }),
      ]),
      C('O3-', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/08/2026',
          deb: '01/09/2026',
          sem: '1',
        }),
      ]),
      C('O4+', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/01/2025',
          deb: '01/02/2025',
          sem: '4',
        }),
      ]),
      C('O4-', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/09/2026',
          deb: '01/10/2026',
          sem: '1',
        }),
      ]),
      C('O5+', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/09/2026',
          deb: '01/10/2023',
          sem: '7',
        }),
      ]),
      C('O5-', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2014',
          spe: 'ODF',
          ap: '01/09/2026',
          deb: '01/10/2023',
          sem: '6',
        }),
      ]),
      C('O6+', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2016',
          spe: 'ODF',
          ap: '01/09/2026',
          deb: '01/10/2025',
          sem: '4',
          denture: 'mixte',
        }),
      ]),
      C('O6-', [
        L({
          code: 'TO',
          coef: '90',
          ddn: '10/03/2016',
          spe: 'ODF',
          ap: '01/09/2026',
          deb: '01/10/2025',
          sem: '4',
          denture: 'permanente',
        }),
      ]),
      C(
        'O7+',
        ['01/08/2026', '01/10/2026', '04/12/2026'].map((d) =>
          L({ code: 'TO', coef: '5', ddn: '10/03/2014', spe: 'ODF', sem: '1', date: d }),
        ),
      ),
      C(
        'O7-',
        ['01/10/2026', '04/12/2026'].map((d) =>
          L({ code: 'TO', coef: '5', ddn: '10/03/2014', spe: 'ODF', sem: '1', date: d }),
        ),
      ),
    ],
  },

  dossier: {
    variant: 'complet',
    cases: [
      C('D1+', [L({ code: 'HBLD634', dents: '14', mt: '120', base: '120', devis: 'N' })]),
      C('D1-', [L({ code: 'HBLD634', dents: '14', mt: '120', base: '120', devis: 'O' })]),
      C('D2+', [L({ code: 'K', coef: '10', mt: '29.2', base: '19.2', dep: '10', devis: 'N' })]),
      C('D2-', [L({ code: 'K', coef: '10', mt: '29.2', base: '19.2', dep: '10', devis: 'O' })]),
      C('D8+', [L({ code: 'K', coef: '10', mt: '99.2', base: '19.2', dep: '80', devis: 'N' })]),
      C('D8-', [L({ code: 'K', coef: '10', mt: '99.2', base: '19.2', dep: '80', devis: 'O' })]),
      C('D9+', [L({ code: 'HBLD634', dents: '14', mt: '600', base: '120', devis: 'O' })]),
      C('D9-', [L({ code: 'HBLD634', dents: '14', mt: '400', base: '120', devis: 'O' })]),
      C('D3+', [L({ code: 'HBQK002', dents: '36', cr: 'N' })]),
      C('D3-', [L({ code: 'HBQK002', dents: '36', cr: 'O' })]),
      C('D4+', [L({ code: 'HBGD036', dents: '46', consent: 'N' })]),
      C('D4-', [L({ code: 'HBGD036', dents: '46', consent: 'O' })]),
      C('D5+', [L({ code: 'GAMA008', mt: '209', base: '209' })]),
      C('D5-', [L({ code: 'GAMA008', mt: '209', base: '209', ap: '01/10/2026' })]),
      C('D11+', [L({ code: 'BANP003', mt: '41.8', base: '41.8' })]),
      C('D11-', [L({ code: 'BANP003', mt: '41.8', base: '0', nr: '1' })]),
    ],
  },

  'dossier-minimal': {
    variant: 'minimal',
    cases: [
      C('D6+', [L({ code: 'HBLD634', dents: '14', mt: '120', base: '120' })]),
      C('D6-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12' })]),
      C('D7+', [L({ code: 'K', coef: '10', mt: '29.2', base: '19.2' })]),
      C('D7-', [L({ code: 'K', coef: '10', mt: '19.2', base: '19.2' })]),
      C('D10+', [L({ code: 'GAMA008', mt: '209', base: '209' })]),
      C('D10-', [L({ code: 'HBMD038', dents: '16', mt: '68.12', base: '68.12' })]),
    ],
  },

  historique: {
    variant: 'complet',
    cases: [
      C(
        'H1+',
        [L({ code: 'HBMD038', dents: '46' })],
        [L({ code: 'HBGD036', dents: '46', date: '01/03/2026', nf: 'PH1' })],
      ),
      C(
        'H1-',
        [L({ code: 'HBMD038', dents: '36' })],
        [L({ code: 'HBGD036', dents: '46', date: '01/03/2026', nf: 'PH1b' })],
      ),
      C(
        'H2+',
        [L({ code: 'HBBD005', dents: '36', ddn: '10/03/2014' })],
        [L({ code: 'HBBD005', dents: '36', date: '01/03/2026', nf: 'PH2', ddn: '10/03/2014' })],
      ),
      C(
        'H2-',
        [L({ code: 'HBBD005', dents: '37', ddn: '10/03/2014' })],
        [L({ code: 'HBBD005', dents: '36', date: '01/03/2026', nf: 'PH2b', ddn: '10/03/2014' })],
      ),
      C(
        'H3+',
        [L({ code: 'HBFD035', dents: '46' })],
        [L({ code: 'HBFD035', dents: '46', date: '01/03/2026', nf: 'PH3' })],
      ),
      C(
        'H3-',
        [L({ code: 'HBFD035', dents: '47' })],
        [L({ code: 'HBFD035', dents: '46', date: '01/03/2026', nf: 'PH3b' })],
      ),
      C(
        'H4+',
        [L({ code: 'HBLD634', dents: '14', devis: 'O' })],
        [L({ code: 'HBLD634', dents: '14', date: '01/01/2025', nf: 'PH4' })],
      ),
      C(
        'H4-',
        [L({ code: 'HBLD634', dents: '14', devis: 'O' })],
        [L({ code: 'HBLD634', dents: '14', date: '01/01/2020', nf: 'PH4b' })],
      ),
      C(
        'H5+',
        [L({ code: 'HBMD044', dents: '26' })],
        [L({ code: 'HBMD038', dents: '26', date: '01/09/2026', nf: 'PH5' })],
      ),
      C(
        'H5-',
        [L({ code: 'HBMD044', dents: '26' })],
        [L({ code: 'HBMD038', dents: '26', date: '01/01/2026', nf: 'PH5b' })],
      ),
      C('H6+', [L({ code: 'HBJD001' })], [L({ code: 'HBJA003', date: '01/09/2026', nf: 'PH6' })]),
      C('H6-', [L({ code: 'HBJD001' })], [L({ code: 'HBJA003', date: '01/01/2026', nf: 'PH6b' })]),
      C(
        'H7+',
        [L({ code: 'TO', coef: '90', ddn: '10/03/2012', spe: 'ODF' })],
        ['10/01/2023', '10/07/2023', '10/01/2024', '10/07/2024', '10/01/2025', '10/07/2025'].map((d, i) =>
          L({ code: 'TO', coef: '90', date: d, nf: `PH7${i}`, ddn: '10/03/2012' }),
        ),
      ),
      C(
        'H7-',
        [L({ code: 'TO', coef: '90', ddn: '10/03/2012', spe: 'ODF' })],
        ['10/07/2023', '10/01/2024', '10/07/2024', '10/01/2025', '10/07/2025'].map((d, i) =>
          L({ code: 'TO', coef: '90', date: d, nf: `PH7b${i}`, ddn: '10/03/2012' }),
        ),
      ),
      C(
        'H8+',
        [L({ code: 'TO', coef: '75', ddn: '10/03/2010', spe: 'ODF' })],
        [L({ code: 'TO', coef: '75', date: '01/01/2026', nf: 'PH8', ddn: '10/03/2010' })],
      ),
      C(
        'H8-',
        [L({ code: 'TO', coef: '75', ddn: '10/03/2010', spe: 'ODF' })],
        [L({ code: 'TO', coef: '50', date: '01/01/2026', nf: 'PH8b', ddn: '10/03/2010' })],
      ),
      C(
        'H9+',
        [L({ code: 'HBMD038', dents: '16', nf: 'P2' })],
        [L({ code: 'HBMD038', dents: '16', nf: 'P1' })],
      ),
      C(
        'H9-',
        [L({ code: 'HBMD038', dents: '16', nf: 'P4' })],
        [L({ code: 'HBMD038', dents: '16', nf: 'P3', date: '01/03/2026' })],
      ),
      C('H10+', [L({ code: 'C', ddn: '11/03/1980' })], [L({ code: 'C', date: '01/03/2026', nf: 'PH10' })]),
      C('H10-', [L({ code: 'C' })], [L({ code: 'C', date: '01/03/2026', nf: 'PH10b' })]),
    ],
  },
};

// --------------------------------------------------------------------------------------------
const csv = (variant, rows) => {
  const cols = VARIANTS[variant];
  const head = cols.map((k) => COLS[k]).join(';');
  return [head, ...rows.map((r) => cols.map((k) => r[k] ?? '').join(';'))].join('\r\n') + '\r\n';
};

const manifestPath = join(root, 'fixtures', 'nouveau', 'scenarios.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.scenarios = manifest.scenarios.filter((s) => !s.name.startsWith('regles-'));
let count = 0;
for (const [name, sc] of Object.entries(SCENARIOS)) {
  const today = sc.cases.flatMap((c) => c.rows.map((o) => fill(c.pat, o)));
  const past = sc.cases.flatMap((c) => c.past.map((o) => fill(c.pat, o)));
  writeFileSync(join(outDir, `${name}.csv`), csv(sc.variant, today));
  const entry = { name: `regles-${name}`, today: `fixtures/nouveau/regles/${name}.csv` };
  if (past.length) {
    writeFileSync(join(outDir, `${name}-passe.csv`), csv(sc.variant, past));
    entry.past = [`fixtures/nouveau/regles/${name}-passe.csv`];
  }
  manifest.scenarios.push(entry);
  count += sc.cases.length;
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `✔ ${Object.keys(SCENARIOS).length} scénarios, ${count} cas écrits dans fixtures/nouveau/regles/`,
);
