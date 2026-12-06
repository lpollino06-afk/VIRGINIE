import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  CentreView,
  ControlView,
  DashboardView,
  HistoryStatsView,
  RuleView,
  Settings,
} from '@cfs/shared';
import { migrate, openDatabase } from '../src/db/database.js';
import { MIGRATIONS } from '../src/db/migrations.js';
import { createTestApp, HOST, REPO, type TestApp } from './helpers.js';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp({ seeds: true });
});
afterEach(() => t.close());

const fixture = (f: string) => readFileSync(join(REPO, 'fixtures', f));
const headers = (centre?: number) => ({ ...HOST, ...(centre ? { 'x-cfs-centre': String(centre) } : {}) });
const get = <T>(url: string, centre?: number) =>
  t.app.inject({ method: 'GET', url, headers: headers(centre) }).then((r) => r.json<T>());
const send = (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown, centre?: number) =>
  t.app.inject({ method, url, headers: headers(centre), payload: payload as never });
const importFor = (centre: number, file: string, slot?: 'midi' | 'soir') =>
  t.app.inject({
    method: 'POST',
    url: '/api/imports',
    headers: {
      ...headers(centre),
      'content-type': 'application/octet-stream',
      'x-file-name': file,
      ...(slot ? { 'x-cfs-slot': slot } : {}),
    },
    payload: fixture(file),
  });

async function addCentre(name: string): Promise<number> {
  return (await send('POST', '/api/centres', { name })).json<CentreView>().id;
}

describe('centres suivis', () => {
  it('un centre « Mon centre » existe au premier lancement ; on en ajoute, renomme', async () => {
    expect(await get<CentreView[]>('/api/centres')).toEqual([{ id: 1, name: 'Mon centre' }]);
    const id = await addCentre('Centre des Lilas');
    await send('PUT', `/api/centres/${id}`, { name: 'Centre des Lilas (Paris 20e)' });
    expect((await get<CentreView[]>('/api/centres')).map((c) => c.name)).toEqual([
      'Mon centre',
      'Centre des Lilas (Paris 20e)',
    ]);
    expect((await get<Settings>('/api/settings', id)).centreName).toBe('Centre des Lilas (Paris 20e)');
  });

  it('historique, contrôle, paramètres et règles sont séparés par centre', async () => {
    const b = await addCentre('Centre B');
    await importFor(1, 'cas2.csv');
    expect((await get<HistoryStatsView>('/api/history/stats', 1)).acts).toBe(23);
    expect((await get<HistoryStatsView>('/api/history/stats', b)).acts).toBe(0);
    expect(
      (await t.app.inject({ method: 'GET', url: '/api/controls/current', headers: headers(b) })).statusCode,
    ).toBe(404);

    await send('PUT', '/api/settings', { delaiJours: 15 }, b);
    expect((await get<Settings>('/api/settings', 1)).delaiJours).toBe(8);
    expect((await get<Settings>('/api/settings', b)).delaiJours).toBe(15);

    await send('PUT', '/api/rules/S1', { enabled: false }, b);
    const s1 = (list: RuleView[]) => list.find((r) => r.id === 'S1')!.enabled;
    expect(s1(await get<RuleView[]>('/api/rules', 1))).toBe(true);
    expect(s1(await get<RuleView[]>('/api/rules', b))).toBe(false);
  });

  it('les réglages du logiciel (arrêt automatique) sont communs à tous les centres', async () => {
    const b = await addCentre('Centre B');
    await send('PUT', '/api/settings', { autoStopHours: 6 }, b);
    expect((await get<Settings>('/api/settings', 1)).autoStopHours).toBe(6);
  });

  it('un centre inconnu est refusé clairement', async () => {
    const r = await t.app.inject({ method: 'GET', url: '/api/history/stats', headers: headers(99) });
    expect(r.statusCode).toBe(404);
    expect(r.json<{ error: string }>().error).toMatch(/Centre introuvable/);
  });
});

describe('accueil : extracts du jour', () => {
  it('chaque créneau affiche le dernier contrôle du jour et ses lignes bloquantes', async () => {
    const b = await addCentre('Centre B');
    await importFor(1, 'cas.csv', 'midi');
    await importFor(1, 'cas2.csv', 'midi'); // extract refait : le dernier l'emporte
    await importFor(b, 'mcs.csv', 'soir');
    await importFor(b, 'inc.csv'); // import ponctuel : aucun créneau

    const d = await get<DashboardView>('/api/dashboard');
    const [c1, c2] = d.centres;
    const v1 = await get<ControlView>('/api/controls/current', 1);
    expect(c1!.slots.midi).toMatchObject({
      fileName: 'cas2.csv',
      rows: 23,
      blockingLines: v1.summary.blockingLines,
    });
    expect(c1!.slots.soir).toBeNull();
    expect(c2!.slots.midi).toBeNull();
    expect(c2!.slots.soir).toMatchObject({ fileName: 'mcs.csv' });
    expect(d.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('un créneau inconnu est refusé', async () => {
    const r = await t.app.inject({
      method: 'POST',
      url: '/api/imports',
      headers: {
        ...HOST,
        'content-type': 'application/octet-stream',
        'x-file-name': 'cas.csv',
        'x-cfs-slot': 'nuit',
      },
      payload: fixture('cas.csv'),
    });
    expect(r.statusCode).toBe(400);
  });

  it('un autre jour, les créneaux sont vides', async () => {
    await importFor(1, 'cas.csv', 'midi');
    const d = await get<DashboardView>('/api/dashboard?date=2020-01-02');
    expect(d.centres[0]!.slots).toEqual({ midi: null, soir: null });
  });
});

describe('suppression d’un centre', () => {
  it('exige le nom exact, supprime ses données, garde les autres centres', async () => {
    const b = await addCentre('Centre B');
    await importFor(b, 'cas2.csv', 'midi');
    expect((await send('DELETE', `/api/centres/${b}?confirm=centre`)).statusCode).toBe(400);
    expect(
      (await send('DELETE', `/api/centres/${b}?confirm=${encodeURIComponent('Centre B')}`)).statusCode,
    ).toBe(200);
    expect((await get<CentreView[]>('/api/centres')).map((c) => c.id)).toEqual([1]);
    const left = t.db.prepare('SELECT COUNT(*) AS n FROM history_acts WHERE centre_id = ?').get(b) as {
      n: number;
    };
    expect(left.n).toBe(0);
  });

  it('le dernier centre ne peut pas être supprimé', async () => {
    const r = await send('DELETE', `/api/centres/1?confirm=${encodeURIComponent('Mon centre')}`);
    expect(r.statusCode).toBe(409);
  });
});

describe('migration d’une base mono-centre (version 2)', () => {
  it('rattache historique, paramètres, règles et suivi au centre n° 1, qui prend le nom du centre', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cfs-mig-'));
    try {
      const db = openDatabase(join(dir, 'cfs.sqlite'));
      migrate(db, { backupsDir: dir, migrations: MIGRATIONS.slice(0, 2) });
      db.exec(`
        INSERT INTO settings (key, value) VALUES ('centreName', '"Centre des Lilas"'), ('delaiJours', '12'), ('autoStopHours', '4');
        INSERT INTO rule_overrides (rule_id, enabled) VALUES ('S1', 0);
        INSERT INTO practitioners (name, specialty) VALUES ('Dr A', 'ODF');
        INSERT INTO imports (file_name, sha256) VALUES ('ancien.csv', 'x');
        INSERT INTO history_acts (act_key, patient, act_date, code, import_id) VALUES ('k1', 'P1', '2026-01-01', 'HBJD001', 1);
        INSERT INTO issue_status (issue_key, status) VALUES ('cle', 'vu');
      `);
      migrate(db, { backupsDir: dir });
      expect(db.prepare('SELECT id, name FROM centres').all()).toEqual([{ id: 1, name: 'Centre des Lilas' }]);
      expect(db.prepare("SELECT centre_id FROM settings WHERE key = 'delaiJours'").get()).toEqual({
        centre_id: 1,
      });
      expect(db.prepare("SELECT centre_id FROM settings WHERE key = 'autoStopHours'").get()).toEqual({
        centre_id: 0,
      });
      expect(db.prepare("SELECT COUNT(*) AS n FROM settings WHERE key = 'centreName'").get()).toEqual({
        n: 0,
      });
      for (const table of ['rule_overrides', 'practitioners', 'imports', 'history_acts', 'issue_status'])
        expect(db.prepare(`SELECT centre_id FROM ${table}`).get(), table).toEqual({ centre_id: 1 });
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
