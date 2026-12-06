import { describe, expect, it } from 'vitest';
import { mapColumns } from '@cfs/shared';
import { addMonthsJs, ageAt, daysBetween, formatFr, parseDate } from '../src/dates.js';
import { normalizeRows } from '../src/normalize.js';
import { num, splitModifiers, splitTeeth, yes } from '../src/values.js';

describe('dates (legacy pd / age / days)', () => {
  it('lit JJ/MM/AAAA, JJ.MM.AA, AAAA-MM-JJ et le n° de série Excel', () => {
    expect(parseDate('04/12/2026')).toBe('2026-12-04');
    expect(parseDate('4-12-26')).toBe('2026-12-04');
    expect(parseDate('10.03.70')).toBe('1970-03-10'); // > 50 → 19xx
    expect(parseDate('10/03/50')).toBe('2050-03-10'); // ≤ 50 → 20xx
    expect(parseDate('2026-12-04T10:30:00')).toBe('2026-12-04');
    expect(parseDate('46023')).toBe('2026-01-01');
    expect(parseDate('46360')).toBe('2026-12-04');
    expect(parseDate(' 04/12/2026 10:30')).toBe('2026-12-04');
  });

  it('refuse les valeurs illisibles', () => {
    expect(parseDate('')).toBeNull();
    expect(parseDate(null)).toBeNull();
    expect(parseDate('décembre')).toBeNull();
    expect(parseDate('1234')).toBeNull();
  });

  it('déborde comme le legacy (31/02 → 03/03)', () => {
    expect(parseDate('31/02/2026')).toBe('2026-03-03');
    expect(addMonthsJs('2026-08-31', -6)).toBe('2026-03-03');
  });

  it('calcule âge révolu et écarts en jours', () => {
    expect(ageAt('2014-03-10', '2026-03-09')).toBe(11);
    expect(ageAt('2014-03-10', '2026-03-10')).toBe(12);
    expect(ageAt(null, '2026-03-10')).toBeNull();
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // passage à l'heure d'été sans effet
    expect(formatFr('2026-12-04')).toBe('04/12/2026');
  });
});

describe('valeurs', () => {
  it('lit les nombres français', () => {
    expect(num('1 234,56')).toBe(1234.56);
    expect(num('68,12 €')).toBe(68.12);
    expect(num('-193.50')).toBe(-193.5);
    expect(num('')).toBeNull();
    expect(num('abc')).toBeNull();
  });
  it('lit O/N, dents et modificateurs comme le legacy', () => {
    expect(yes('Oui')).toBe(true);
    expect(yes('N')).toBe(false);
    expect(splitTeeth('11,21 3')).toEqual(['11', '21', '03']);
    expect(splitModifiers('N9')).toEqual(['N', '9']);
    expect(splitModifiers('N 9')).toEqual(['N', '9']);
    expect(splitModifiers('u+f')).toEqual(['U', 'F']);
    expect(splitModifiers('')).toEqual([]);
  });
});

describe('normalisation d’une ligne (legacy prep)', () => {
  const headers = [
    'Date Acte',
    'Praticien',
    'N° dossier patient',
    'Date de naissance',
    'Code Acte',
    'Coefficient',
    'Dents',
    'Modificateurs',
    'Honoraire facturé',
    'Nature',
    'Libellé Acte',
  ];
  const mapping = mapColumns(headers);
  const row = (o: Record<string, string>) => Object.fromEntries(headers.map((h) => [h, o[h] ?? '']));

  it('normalise code, dates, âge, dents, modificateurs et séance', () => {
    const [a] = normalizeRows(
      [
        row({
          'Date Acte': '05/12/2026',
          Praticien: 'Dr A',
          'N° dossier patient': '9003',
          'Date de naissance': '10/03/2005',
          'Code Acte': ' hbgd 036',
          Dents: '46',
          Modificateurs: '9',
          'Honoraire facturé': '50,70',
        }),
      ],
      { mapping },
    );
    expect(a).toMatchObject({
      line: 1,
      code: 'HBGD036',
      nomenc: 'CCAM',
      D: '2026-12-05',
      B: '2005-03-10',
      age: 21,
      dl: ['46'],
      mods: ['9'],
      avoir: false,
      key: '9003|2026-12-05|Dr A',
    });
  });

  it('reconnaît un avoir (nature A ou montant négatif) et prend la valeur absolue du coefficient', () => {
    const rows = normalizeRows(
      [
        row({ 'Code Acte': 'TO', Coefficient: '-90', 'Honoraire facturé': '-193,50' }),
        row({ 'Code Acte': 'C', Nature: 'Avoir' }),
      ],
      { mapping },
    );
    expect(rows[0]).toMatchObject({ nomenc: 'NGAP', avoir: true, coefN: 90 });
    expect(rows[1]!.avoir).toBe(true);
    expect(rows[1]!.line).toBe(2);
  });

  it('déduit le semestre du libellé, sauf « demi »', () => {
    const [a, b] = normalizeRows(
      [row({ 'Libellé Acte': 'Traitement ODF semestre 3' }), row({ 'Libellé Acte': 'demi-semestre 2' })],
      { mapping },
    );
    expect(a!.semestre).toBe('3');
    expect(b!.semestre).toBe('');
  });

  it('reprend la spécialité des paramètres si l’export n’en a pas', () => {
    const [a] = normalizeRows([row({ Praticien: 'Dr O' })], { mapping, specialties: { 'Dr O': 'ODF' } });
    expect(a!.spe).toBe('ODF');
  });
});
