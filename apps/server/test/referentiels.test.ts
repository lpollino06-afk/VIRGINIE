import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RefVersion, TariffRow } from '@cfs/shared';
import { readLargestSheetGrid } from '../src/services/import/xlsx.js';
import { convertCcamGrid } from '../src/services/referentiels/ccamXls.js';
import { loadSeeds, loadTypes } from '../src/services/referentiels/seed.js';
import { tariffs } from '../src/services/referentiels/queries.js';
import { createTestApp, HOST, REPO, upload, type TestApp } from './helpers.js';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp({ seeds: true });
});
afterEach(() => t.close());

const get = (url: string) => t.app.inject({ method: 'GET', url, headers: HOST });

describe('chargement des référentiels livrés', () => {
  it('charge CCAM, NGAP, tarifs, plafonds HLF et tarifs C2S avec leur version', async () => {
    const v = (await get('/api/ref/versions')).json<RefVersion[]>();
    const byName = Object.fromEntries(v.map((x) => [x.name, x]));
    expect(byName.ccam).toMatchObject({ version: '84', effectiveDate: '2026-07-31', count: 8261 });
    expect(byName.ngap).toMatchObject({ version: '16/11/2026', count: 253 });
    expect(byName.hlf).toMatchObject({ effectiveDate: '2026-01-01', count: 127 });
    expect(byName['c2s-dentaire']?.count).toBe(62);
    expect(byName['c2s-odf']?.count).toBe(8);
    expect(byName['tarifs-ngap']?.source).toContain('avenant 11 infirmiers');
  });

  it('ne recharge pas un référentiel déjà à jour', () => {
    expect(loadSeeds(t.db, t.paths.seedDir)).toEqual([]);
  });
});

describe('recherche dans les nomenclatures', () => {
  it('trouve un code CCAM exact en premier, et par mots du libellé', async () => {
    const exact = (await get('/api/ref/ccam?q=HBJD001')).json();
    expect(exact.items[0]).toMatchObject({ code: 'HBJD001', tariff: 28.92, actType: '' });
    expect(exact.items[0].notes).toMatch(/deux actes au plus/);
    const words = (await get('/api/ref/ccam?q=detartrage%20polissage')).json();
    expect(words.items.map((x: { code: string }) => x.code)).toContain('HBJD001');
    const echo = (await get('/api/ref/ccam?q=ZCQM001')).json();
    expect(echo.items[0].actType).toBe('E'); // type d'acte conservé (Q14)
  });

  it('trouve un acte NGAP par lettre clé et coefficient', async () => {
    const r = (await get('/api/ref/ngap?q=TO%2090')).json();
    expect(r.items.some((x: { letter: string; coef: number }) => x.letter === 'TO' && x.coef === 90)).toBe(
      true,
    );
  });
});

describe('tarifs NGAP datés', () => {
  it('donne la valeur en vigueur à une date', () => {
    const rows = tariffs(t.db, '2026-12-06');
    const g = rows.find((r) => r.code === 'G')!;
    expect(g).toMatchObject({ current: 30, currentSince: '2024-12-22' });
    expect(rows.find((r) => r.code === 'AMI')).toMatchObject({ current: 3.35, currentSince: '2026-11-06' });
    expect(tariffs(t.db, '2026-11-05').find((r) => r.code === 'AMI')?.current).toBe(3.15);
  });

  it('une valeur saisie par le centre s’ajoute à l’historique et se supprime', async () => {
    const add = await t.app.inject({
      method: 'POST',
      url: '/api/ref/tarifs-ngap',
      headers: HOST,
      payload: { code: 'g', effectiveDate: '2026-12-01', value: 31.5, source: 'Test' },
    });
    expect(add.statusCode).toBe(200);
    const g = add.json<TariffRow[]>().find((r) => r.code === 'G')!;
    expect(g.current).toBe(31.5);
    expect(g.history.at(-1)).toMatchObject({ origin: 'user', source: 'Test' });

    const seedDel = await t.app.inject({
      method: 'DELETE',
      url: '/api/ref/tarifs-ngap/G/2024-12-22',
      headers: HOST,
    });
    expect(seedDel.statusCode).toBe(404); // un tarif livré ne se supprime pas
    const del = await t.app.inject({
      method: 'DELETE',
      url: '/api/ref/tarifs-ngap/G/2026-12-01',
      headers: HOST,
    });
    expect(del.json<TariffRow[]>().find((r) => r.code === 'G')?.current).toBe(30);
  });

  it('refuse une saisie invalide', async () => {
    const bad = await t.app.inject({
      method: 'POST',
      url: '/api/ref/tarifs-ngap',
      headers: HOST,
      payload: { code: 'G', effectiveDate: '01/12/2026', value: 30 },
    });
    expect(bad.statusCode).toBe(400);
  });
});

describe('plafonds et tarifs C2S', () => {
  it('liste les plafonds HLF avec le libellé CCAM et le panier', async () => {
    const hlf = (await get('/api/ref/hlf')).json();
    const h = hlf.find((x: { code: string }) => x.code === 'HBLD634');
    expect(h).toMatchObject({ basket: 'RAC 0', ceiling: 515 });
    expect(h.label).toMatch(/couronne/);
  });
  it('liste les tarifs C2S orthodontie', async () => {
    const odf = (await get('/api/ref/c2s-odf')).json();
    expect(odf.find((x: { coef: number }) => x.coef === 90)).toMatchObject({
      responsibilityTariff: 193.5,
      maxTariff: 464,
    });
  });
});

describe('import d’une CCAM ameli', () => {
  const xls = readFileSync(join(REPO, 'docs', 'sources', 'ccam-v84.xls'));

  it('la conversion du fichier ameli v84 est identique à legacy/ccam.json', () => {
    const legacy = JSON.parse(readFileSync(join(REPO, 'legacy', 'ccam.json'), 'utf8'));
    const { data } = convertCcamGrid(readLargestSheetGrid(xls), loadTypes(join(REPO, 'data-seed')), 'test');
    expect({ v: data.v, date: data.date }).toEqual({ v: legacy.v, date: legacy.date });
    expect(data.codes).toEqual(legacy.codes);
  }, 30_000);

  it('remplace la CCAM en base, après sauvegarde, et n’est plus écrasée par la CCAM livrée', async () => {
    const res = await upload(t.app, '/api/ref/ccam/import', 'ccam-v84.xls', xls);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ version: '84', count: 8261, priorAgreement: 90, conditional: 210 });
    const v = (await get('/api/ref/versions')).json<RefVersion[]>().find((x) => x.name === 'ccam')!;
    expect(v.source).toMatch(/Importée par l’utilisateur/);
    expect(loadSeeds(t.db, t.paths.seedDir)).toEqual([]);
  }, 30_000);

  it('refuse un fichier qui n’est pas la CCAM', async () => {
    const res = await upload(t.app, '/api/ref/ccam/import', 'autre.csv', Buffer.from('a;b\r\n1;2\r\n'));
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toMatch(/Colonne « Code » introuvable/);
  });
});
