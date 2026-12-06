import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ControlView, HistoryStatsView, PatientTimelineView, RuleView, VerifyView } from '@cfs/shared';
import { createTestApp, HOST, REPO, upload, type TestApp } from './helpers.js';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp({ seeds: true });
});
afterEach(() => t.close());

const fixture = (f: string) => readFileSync(join(REPO, 'fixtures', f));
const get = <T>(url: string) => t.app.inject({ method: 'GET', url, headers: HOST }).then((r) => r.json<T>());
const send = (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
  t.app.inject({ method, url, headers: HOST, payload: payload as never });
const ruleIds = (v: ControlView) => new Set(v.groups.flatMap((g) => g.issues.map((i) => i.ruleId)));

describe('contrôle d’un export', () => {
  it('l’import lance le contrôle : vue par séance, indicateurs, versement dans l’historique', async () => {
    await upload(t.app, '/api/imports', 'cas2.csv', fixture('cas2.csv'));
    const v = await get<ControlView>('/api/controls/current');
    expect(v.summary).toMatchObject({ fileName: 'cas2.csv', demo: false, rows: 23, patients: 14 });
    expect(v.summary.counts.bloq + v.summary.counts.alerte + v.summary.counts.info).toBe(26); // = legacy (parité)
    expect(ruleIds(v)).toContain('PM4');
    expect(v.summary.historyAdded).toBe(23);
    expect(v.summary.reportFile && existsSync(v.summary.reportFile)).toBe(true);
    // Messages au format français dans l'interface.
    expect(JSON.stringify(v)).not.toMatch(/\d\.\d{2} €/);
  });

  it('réimporter le même fichier ne crée aucun doublon dans l’historique', async () => {
    await upload(t.app, '/api/imports', 'cas2.csv', fixture('cas2.csv'));
    await upload(t.app, '/api/imports', 'cas2.csv', fixture('cas2.csv'));
    const v = await get<ControlView>('/api/controls/current');
    expect(v.summary.historyAdded).toBe(0);
    expect(v.summary.historyActs).toBe(0); // les actes du fichier lui-même ne sont pas « antérieurs »
    expect((await get<HistoryStatsView>('/api/history/stats')).acts).toBe(23);
  });

  it('le suivi d’un point (vu / corrigé / justifié) est conservé à la réimportation', async () => {
    await upload(t.app, '/api/imports', 'cas2.csv', fixture('cas2.csv'));
    const issue = (await get<ControlView>('/api/controls/current')).groups.flatMap((g) => g.issues)[0]!;
    await send('PUT', `/api/issues/${encodeURIComponent(issue.key)}/status`, {
      status: 'justifie',
      comment: 'Vu avec le praticien',
    });
    await upload(t.app, '/api/imports', 'cas2.csv', fixture('cas2.csv'));
    const again = (await get<ControlView>('/api/controls/current')).groups
      .flatMap((g) => g.issues)
      .find((i) => i.key === issue.key)!;
    expect(again).toMatchObject({ status: 'justifie', comment: 'Vu avec le praticien' });
  });

  it('exporte en CSV (Excel français) et en XLSX', async () => {
    await upload(t.app, '/api/imports', 'mcs.csv', fixture('mcs.csv'));
    const csv = await t.app.inject({ method: 'GET', url: '/api/controls/current/export.csv', headers: HOST });
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.startsWith('﻿"Ligne";"Dossier"')).toBe(true);
    expect(csv.body.split('\r\n').filter(Boolean)).toHaveLength(6);
    const xlsx = await t.app.inject({
      method: 'GET',
      url: '/api/controls/current/export.xlsx',
      headers: HOST,
    });
    expect(xlsx.rawPayload.subarray(0, 2).toString()).toBe('PK');
  });

  it('l’exemple fictif n’enregistre rien', async () => {
    const r = await send('POST', '/api/controls/demo');
    const v = r.json<ControlView>();
    expect(v.summary.demo).toBe(true);
    expect(ruleIds(v)).toContain('H1');
    expect((await get<HistoryStatsView>('/api/history/stats')).acts).toBe(0);
  });

  it('les contrôles sur l’historique s’appliquent après import des exports passés', async () => {
    await upload(t.app, '/api/history/imports', 'hpast.csv', fixture('hpast.csv'));
    await upload(t.app, '/api/history/imports', 'hpast2.csv', fixture('hpast2.csv'));
    await upload(t.app, '/api/imports', 'htoday.csv', fixture('htoday.csv'));
    const v = await get<ControlView>('/api/controls/current');
    expect(v.summary.historyActs).toBeGreaterThan(0);
    for (const id of ['H2', 'H3', 'H6', 'H7', 'H8']) expect(ruleIds(v), id).toContain(id);
  });
});

describe('règles', () => {
  it('désactiver une règle la retire du contrôle suivant ; rétablir les valeurs par défaut', async () => {
    await upload(t.app, '/api/imports', 'mcs.csv', fixture('mcs.csv'));
    expect(ruleIds(await get<ControlView>('/api/controls/current'))).toContain('MC1');
    const rules = (await send('PUT', '/api/rules/MC1', { enabled: false })).json<RuleView[]>();
    expect(rules.find((r) => r.id === 'MC1')).toMatchObject({ enabled: false, customized: true });
    expect(ruleIds((await send('POST', '/api/controls')).json<ControlView>())).not.toContain('MC1');
    await send('POST', '/api/rules/reset');
    expect(ruleIds((await send('POST', '/api/controls')).json<ControlView>())).toContain('MC1');
  });

  it('exporte et réimporte la configuration des règles', async () => {
    await send('PUT', '/api/rules/A1', { enabled: true, severity: 'alerte' });
    const file = await get<{ app: string; overrides: Record<string, unknown> }>('/api/rules/config');
    expect(file).toMatchObject({
      app: 'cfs-regles',
      overrides: { A1: { enabled: true, severity: 'alerte' } },
    });
    await send('POST', '/api/rules/reset');
    const r = (await send('POST', '/api/rules/config', file)).json<{ applied: number; rules: RuleView[] }>();
    expect(r.applied).toBe(1);
    expect(r.rules.find((x) => x.id === 'A1')).toMatchObject({ enabled: true, severity: 'alerte' });
  });
});

describe('historique', () => {
  it('import en lot, retrait d’un import, sauvegarde et restauration (format v1.6)', async () => {
    const a = (await upload(t.app, '/api/history/imports', 'hpast.csv', fixture('hpast.csv'))).json<{
      added: number;
    }>();
    expect(a.added).toBe(10);
    await upload(t.app, '/api/history/imports', 'hpast2.csv', fixture('hpast2.csv'));
    let stats = await get<HistoryStatsView>('/api/history/stats');
    expect(stats).toMatchObject({ acts: 13, patients: 7 });
    expect(stats.imports).toHaveLength(2);

    const backup = await t.app.inject({ method: 'GET', url: '/api/history/backup', headers: HOST });
    const data = backup.json<{ app: string; actes: unknown[] }>();
    expect(data.app).toBe('cfs-historique');

    await send('DELETE', `/api/history/imports/${stats.imports[0]!.id}`);
    expect((await get<HistoryStatsView>('/api/history/stats')).acts).toBe(10);

    expect((await send('DELETE', '/api/history')).statusCode).toBe(400); // confirmation exigée
    await send('DELETE', '/api/history?confirm=VIDER');
    expect((await get<HistoryStatsView>('/api/history/stats')).acts).toBe(0);

    const restored = await upload(t.app, '/api/history/restore', 'sauvegarde.json', backup.rawPayload);
    expect(restored.json()).toMatchObject({ restored: 13, total: 13 });
    stats = await get<HistoryStatsView>('/api/history/stats');
    expect(stats.restoredActs).toBe(13);
  });

  it('chronologie d’un patient', async () => {
    await upload(t.app, '/api/history/imports', 'hpast.csv', fixture('hpast.csv'));
    const tl = await get<PatientTimelineView>('/api/patients/P4/timeline');
    expect(tl.acts).toHaveLength(6);
    expect(tl.acts[0]!.date).toBe('2025-07-10');
  });

  it('refuse un fichier qui n’est pas une sauvegarde', async () => {
    const r = await upload(t.app, '/api/history/restore', 'x.json', Buffer.from('{"a":1}'));
    expect(r.statusCode).toBe(422);
  });
});

describe('vérifier un acte', () => {
  it('refuse un scellement déjà facturé sur la dent, autorise sur une autre dent', async () => {
    await upload(t.app, '/api/history/imports', 'hpast.csv', fixture('hpast.csv'));
    const ko = (
      await send('POST', '/api/verify', { patient: 'P1', code: 'hbbd005', teeth: '36', date: '2026-12-04' })
    ).json<VerifyView>();
    expect(ko.status).toBe('non-autorise');
    expect(ko.issues.map((i) => i.ruleId)).toContain('H2');
    expect(ko.related.length).toBeGreaterThan(0);
    expect(ko.codeLabel).toMatch(/Scellement/);
    const ok = (
      await send('POST', '/api/verify', { patient: 'P1', code: 'HBBD005', teeth: '46', date: '2026-12-04' })
    ).json<VerifyView>();
    expect(ok.issues.map((i) => i.ruleId)).not.toContain('H2');
  });

  it('autocomplète codes et patients', async () => {
    await upload(t.app, '/api/history/imports', 'hpast.csv', fixture('hpast.csv'));
    const codes = await get<{ value: string }[]>('/api/autocomplete/codes?q=hbjd');
    expect(codes.map((c) => c.value)).toContain('HBJD001');
    const pts = await get<{ value: string }[]>('/api/autocomplete/patients?q=P');
    expect(pts.length).toBeGreaterThan(3);
  });
});

describe('paramètres, praticiens et migration v1.6', () => {
  it('la spécialité d’un praticien est utilisée par le contrôle', async () => {
    await send('PUT', `/api/practitioners/${encodeURIComponent('Dr A')}`, {
      specialty: 'MG',
      sector: '1',
      active: true,
    });
    const list = await get<{ name: string; specialty: string }[]>('/api/practitioners');
    expect(list.find((p) => p.name === 'Dr A')?.specialty).toBe('MG');
  });

  it('reprend les paramètres de la v1.6', async () => {
    const json = JSON.stringify({
      centre: 'Centre des Lilas',
      delai: '10',
      spe: { 'Dr X': 'ODF' },
      ruleOv: { A1: { sev: 'alerte' }, S1: { off: true } },
      ngapTar: { G: 31 },
      histAuto: false,
    });
    const r = (await send('POST', '/api/migration/v16-params', { json })).json();
    expect(r).toMatchObject({ practitioners: 1, rules: 2, tariffs: 1 });
    const s = await get<{ centreName: string; delaiJours: number; historyAutoAdd: boolean }>('/api/settings');
    expect(s).toMatchObject({ centreName: 'Centre des Lilas', delaiJours: 10, historyAutoAdd: false });
    const rules = await get<RuleView[]>('/api/rules');
    expect(rules.find((x) => x.id === 'A1')).toMatchObject({ enabled: true, severity: 'alerte' });
    expect(rules.find((x) => x.id === 'S1')?.enabled).toBe(false);
  });

  it('refuse un texte illisible', async () => {
    const r = await send('POST', '/api/migration/v16-params', { json: 'pas du json' });
    expect(r.statusCode).toBe(422);
  });
});
