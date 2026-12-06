/**
 * Exemple FICTIF (« Charger un exemple »), repris du legacy (`demo()` et `demoHist()`) :
 * patients, actes et historique inventés, datés par rapport au jour courant. Rien n'est enregistré.
 */
import { addMonthsJs, formatFr, fromYmd, type IsoDate } from './dates.js';
import type { HistAct } from './context.js';
import type { RawRow } from './normalize.js';

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** NIR fictif avec clé valide. */
function nir(s: string, yy: string, mm: string, dep: string, rest: string): string {
  const b = s + yy + mm + dep + rest;
  return b + pad2(97 - Number(BigInt(b) % 97n));
}

const COLUMNS = [
  'date',
  'heure',
  'praticien',
  'specialite',
  'dossier',
  'nom',
  'ddn',
  'nir',
  'fin_droits_amo',
  'mutuelle',
  'num_adherent',
  'fin_droits_amc',
  'tiers_payant',
  'code',
  'coef',
  'dent',
  'modificateurs',
  'association',
  'montant',
  'base',
  'part_amo',
  'part_amc',
  'part_patient',
  'date_ap',
  'debut_odf',
  'semestre',
  'denture',
  'pre_chirurgie',
  'devis',
  'consentement',
  'compte_rendu',
  'urgence_regulee',
  'handicap',
  'justification',
  'nomenclature',
  'prix_unitaire',
];

/** Export fictif du jour. */
export function demoRows(today: IsoDate): { headers: string[]; rows: RawRow[] } {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const T = formatFr(today);
  const yearsAgo = (n: number): IsoDate => fromYmd(y - n, m, d);
  const monthsAgo = (n: number): string => formatFr(addMonthsJs(today, -n));
  const fin = formatFr(fromYmd(y + 1, 1, 31));
  const old = formatFr(fromYmd(y, m - 1, 1));

  const pat = (
    id: string,
    nom: string,
    age: number,
    s: string,
    amc: string,
    extra: Record<string, string> = {},
  ) => {
    const b = yearsAgo(age);
    const birth = fromYmd(Number(b.slice(0, 4)), 3, Number(b.slice(8, 10)));
    return {
      dossier: id,
      nom,
      ddn: formatFr(birth),
      nir: nir(s, pad2(Number(birth.slice(0, 4)) % 100), '03', '06', '088' + id.slice(-3)),
      fin_droits_amo: fin,
      mutuelle: amc,
      num_adherent: amc ? 'AD' + id : '',
      fin_droits_amc: amc ? fin : '',
      tiers_payant: amc ? 'AMO+AMC' : 'AMO',
      ...extra,
    };
  };
  const rows: RawRow[] = [];
  const a = (p: Record<string, string>, pr: string, spe: string, o: Record<string, string>): void => {
    const row: Record<string, string> = Object.fromEntries(COLUMNS.map((c) => [c, '']));
    Object.assign(row, { date: T, heure: '10:30', praticien: pr, specialite: spe }, p, o);
    rows.push(row);
  };

  const p1 = pat('1042', 'MARTIN Léa', 34, '2', 'Mutuelle A');
  const p2 = pat('1043', 'BERNARD Hugo', 9, '1', 'Mutuelle B');
  const p3 = pat('1044', 'PETIT Inès', 14, '2', 'Mutuelle A');
  const p4 = pat('1045', 'ROUX Karim', 17, '1', '');
  const p5 = pat('1046', 'LEROY Anne', 58, '2', 'Mutuelle C', { num_adherent: '' });
  const p6 = pat('1047', 'GARNIER Paul', 71, '1', '', { fin_droits_amo: old });
  const p7 = pat('1048', 'FAURE Chloé', 22, '2', 'Mutuelle B');
  const p8 = pat('1049', 'MOREL Théo', 12, '1', 'Mutuelle A', { nir: '1140306088' + '12345' });
  const D1 = 'Dr DUVAL';
  const D2 = 'Dr ROSSI';
  const D3 = 'Dr NOËL';
  a(p1, D1, 'OMNI', {
    code: 'HBMD038',
    dent: '26',
    montant: '68.12',
    base: '68.12',
    part_amo: '40.87',
    part_amc: '27.25',
    part_patient: '0',
    association: '1',
  });
  a(p1, D1, 'OMNI', { code: 'HBQK002', dent: '26', compte_rendu: 'N' });
  a(p1, D1, 'OMNI', { nomenclature: 'NGAP', code: 'C', montant: '23.00', base: '23.00' });
  a(p2, D1, 'OMNI', {
    code: 'HBMD053',
    dent: '36',
    modificateurs: 'N 9',
    montant: '44.39',
    base: '44.39',
    association: '1',
  });
  a(p2, D1, 'OMNI', {
    code: 'HBMD050',
    dent: '75',
    modificateurs: 'N',
    montant: '60.16',
    base: '60.16',
    association: '2',
  });
  a(p3, D2, 'ODF', {
    nomenclature: 'NGAP',
    code: 'TO',
    coef: '90',
    date_ap: monthsAgo(4),
    debut_odf: monthsAgo(3),
    semestre: '2',
    denture: 'permanente',
    montant: '193.50',
    base: '193.50',
  });
  a(p4, D2, 'ODF', {
    nomenclature: 'NGAP',
    code: 'TO',
    coef: '90',
    date_ap: monthsAgo(8),
    debut_odf: monthsAgo(1),
    semestre: '1',
    montant: '193.50',
    base: '193.50',
  });
  a(p8, D2, 'ODF', {
    nomenclature: 'NGAP',
    code: 'TO',
    coef: '90',
    date_ap: '',
    debut_odf: monthsAgo(30),
    semestre: '7',
    denture: 'mixte',
    montant: '193.50',
    base: '193.50',
  });
  a(p8, D2, 'ODF', {
    nomenclature: 'NGAP',
    code: 'Z',
    coef: '15',
    compte_rendu: 'O',
    montant: '19.95',
    base: '19.95',
  });
  a(p5, D1, 'OMNI', {
    code: 'HBLD634',
    dent: '14',
    devis: 'N',
    montant: '500.00',
    base: '120.00',
    part_amo: '84.00',
    part_amc: '300.00',
    part_patient: '100.00',
  });
  a(p6, D3, 'MG', { nomenclature: 'NGAP', code: 'G', montant: '30.00', base: '30.00', modificateurs: 'F' });
  a(p7, D1, 'OMNI', {
    code: 'HBGD035',
    dent: '75',
    modificateurs: 'U',
    heure: '14:10',
    consentement: 'N',
    montant: '50.15',
    base: '50.15',
    association: '1',
  });
  a(p7, D1, 'OMNI', {
    nomenclature: 'NGAP',
    code: 'SNP',
    urgence_regulee: 'N',
    montant: '15.00',
    base: '15.00',
  });
  a(p7, D1, 'OMNI', { code: 'HBGD035', dent: '75', montant: '25.00', base: '25.00', association: '7' });
  a(pat('1050', 'CARON Noé', 42, '1', 'Mutuelle C'), D1, 'OMNI', {
    nomenclature: 'NGAP',
    code: 'CD',
    montant: '23.00',
    base: '23.00',
  });
  a(pat('1051', 'BLANC Lou', 30, '2', 'Mutuelle A'), D1, 'OMNI', {
    code: 'HBJD001',
    dent: '03',
    montant: '28.92',
    base: '28.92',
    part_amo: '17.35',
    part_amc: '11.57',
    part_patient: '0',
  });
  a(pat('1052', 'DUMAS Éric', 66, '1', 'Mutuelle B'), D1, 'OMNI', { nomenclature: 'NGAP', code: 'CXD' });
  const M1 = 'Dr BLANCHARD';
  const M2 = 'Dr KESSLER (cardio)';
  const q1 = pat('2001', 'NOEL Jade', 8, '2', 'Mutuelle A');
  const q2 = pat('2002', 'PERRIN Marc', 70, '1', 'Mutuelle B');
  const q3 = pat('2003', 'GIRAUD Lina', 45, '2', 'Mutuelle C');
  const q4 = pat('2004', 'LAMBERT Yves', 62, '1', 'Mutuelle A');
  a(q1, M1, 'MG', { nomenclature: 'NGAP', code: 'G', montant: '30.00', base: '30.00' });
  a(q1, M1, 'MG', { nomenclature: 'NGAP', code: 'MEG', montant: '5.00', base: '5.00' });
  a(q2, M1, 'MG', { nomenclature: 'NGAP', code: 'G', montant: '40.00', base: '30.00' });
  a(q2, M1, 'MG', { nomenclature: 'NGAP', code: 'MOP', montant: '5.00', base: '5.00' });
  a(q2, M1, 'MG', { code: 'DEQP003', montant: '14.77', base: '14.77' });
  a(q3, M1, 'MG', { nomenclature: 'NGAP', code: 'TCG', heure: '21:30', montant: '30.00', base: '30.00' });
  a(q3, M1, 'MG', { nomenclature: 'NGAP', code: 'MN', heure: '21:30', montant: '35.00', base: '35.00' });
  a(q4, M2, 'CARDIO', { nomenclature: 'NGAP', code: 'CsC', montant: '49.00', base: '49.00' });
  a(q4, M2, 'CARDIO', { code: 'DEQP003', montant: '14.77', base: '14.77' });
  a(q4, M1, 'MG', { nomenclature: 'NGAP', code: 'G', montant: '30.00', base: '30.00' });
  a(q4, M1, 'MG', { code: 'QZHA001', prix_unitaire: '21.43', montant: '21.43', base: '21.43' });
  return { headers: COLUMNS, rows };
}

/** Historique fictif de l'exemple (actes antérieurs de quelques patients). */
export function demoHistory(today: IsoDate): HistAct[] {
  const h = (p: string, months: number, code: string, dent: string, o: Partial<HistAct> = {}): HistAct => {
    const date = addMonthsJs(today, -months);
    return {
      id: `demo|${p}|${code}|${months}`,
      patient: p,
      date,
      code,
      teeth: dent,
      invoice: `F-${p}-${months}`,
      coef: null,
      practitioner: 'Dr DUVAL',
      specialty: 'OMNI',
      amount: null,
      nir: '',
      birth: null,
      semester: '',
      source: `export du ${formatFr(date)}`,
      ...o,
    };
  };
  return [
    h('1042', 3, 'HBMD044', '26'),
    h('1043', 8, 'HBGD036', '36'),
    h('1051', 2, 'HBJD001', '03'),
    h('1051', 4, 'HBJD001', '03'),
    h('1046', 30, 'HBLD634', '14'),
    h('2004', 6, 'G', '', { nir: '162036088004512', practitioner: 'Dr BLANCHARD' }),
  ];
}
