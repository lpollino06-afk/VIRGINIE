import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import iconv from 'iconv-lite';
import * as XLSX from 'xlsx';
import type { ImportSummary } from '@cfs/shared';
import { createTestApp, HOST, REPO, upload, type TestApp } from './helpers.js';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

const fixturesDir = join(REPO, 'fixtures');
const fixtures = readdirSync(fixturesDir).filter((f) => f.endsWith('.csv'));
const dataLines = (text: string): number =>
  text
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim()).length;

describe('import des fixtures', () => {
  it.each(fixtures)('%s : toutes les lignes, colonnes indispensables reconnues', async (f) => {
    const buf = readFileSync(join(fixturesDir, f));
    const res = await upload(t.app, '/api/imports', f, buf);
    expect(res.statusCode).toBe(200);
    const s = res.json<ImportSummary>();
    expect(s.rowCount).toBe(dataLines(buf.toString('utf8')));
    expect(s.missingRequired).toEqual([]);
    expect(s.stats.invalidDates).toBe(0);
    expect(s.formatDetail).toContain('point-virgule');
  });

  it('calcule les statistiques de l’export (cas2.csv)', async () => {
    const s = (
      await upload(t.app, '/api/imports', 'cas2.csv', readFileSync(join(fixturesDir, 'cas2.csv')))
    ).json<ImportSummary>();
    expect(s.stats).toMatchObject({
      patients: 14,
      practitioners: 7,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-05',
      ccam: 7,
      ngap: 16,
    });
    expect(s.fields.find((x) => x.key === 'spe')?.header).toBe('Specialite');
  });
});

describe('export Veasy', () => {
  const header = readFileSync(join(REPO, 'docs', 'veasy-entete-colonnes.txt'), 'utf8').split(/\r?\n/)[1]!;
  const cols = header.split(';');
  const line = cols
    .map(
      (c) =>
        ({
          'N° dossier patient': '1042',
          'Date Acte': '04/12/2026',
          Praticien: 'Dr A',
          'Code Acte': 'HBMD038',
          'Honoraire facturé': '68,12',
          Nature: 'F',
        })[c] ?? '',
    )
    .join(';');

  it('reconnaît le profil Veasy et 28 colonnes', async () => {
    const s = (
      await upload(t.app, '/api/imports', 'veasy.csv', Buffer.from(`${header}\r\n${line}\r\n`))
    ).json<ImportSummary>();
    expect(s.profile).toBe('veasy');
    expect(s.fields.filter((f) => f.header)).toHaveLength(28);
    expect(s.missingRequired).toEqual([]);
    const missing = s.fields.filter((f) => !f.header).map((f) => f.key);
    expect(missing).toEqual(expect.arrayContaining(['modif', 'assoc', 'ap', 'devis', 'spe']));
    expect(s.fields.find((f) => f.key === 'devis')?.rules).toEqual(['D1', 'D2']);
  });

  it('lit un export Veasy en Windows-1252', async () => {
    const buf = iconv.encode(`${header}\r\n${line}\r\n`, 'windows-1252');
    const s = (await upload(t.app, '/api/imports', 'veasy-ansi.csv', buf)).json<ImportSummary>();
    expect(s.formatDetail).toContain('Windows-1252');
    expect(s.fields.find((f) => f.key === 'patient')?.header).toBe('N° dossier patient');
    expect(s.fields.find((f) => f.key === 'montant')?.header).toBe('Honoraire facturé');
  });

  it('lit un export en UTF-16 avec BOM', async () => {
    const buf = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      iconv.encode(`${header}\r\n${line}\r\n`, 'utf-16le'),
    ]);
    const s = (await upload(t.app, '/api/imports', 'veasy-utf16.txt', buf)).json<ImportSummary>();
    expect(s.formatDetail).toContain('UTF-16');
    expect(s.rowCount).toBe(1);
    expect(s.missingRequired).toEqual([]);
  });
});

describe('autres formats', () => {
  it('lit un fichier tabulé (correction Q1)', async () => {
    const text = 'Date Acte\tPraticien\tN° dossier patient\tCode Acte\n04/12/2026\tDr A\t1\tC\n';
    const s = (await upload(t.app, '/api/imports', 'tab.txt', Buffer.from(text))).json<ImportSummary>();
    expect(s.formatDetail).toContain('tabulation');
    expect(s.missingRequired).toEqual([]);
  });

  it('lit un classeur Excel, dates comprises', async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Date Acte', 'Praticien', 'N° dossier patient', 'Code Acte', 'Honoraire facturé'],
      [new Date(Date.UTC(2026, 11, 4)), 'Dr A', 1042, 'HBMD038', 68.12],
      [new Date(Date.UTC(2026, 11, 5)), 'Dr A', 1043, 'C', 30],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Export');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const res = await upload(t.app, '/api/imports', 'export.xlsx', buf);
    const s = res.json<ImportSummary>();
    expect(s.format).toBe('excel');
    expect(s.formatDetail).toContain('Export');
    expect(s.stats).toMatchObject({ periodStart: '2026-12-04', periodEnd: '2026-12-05', patients: 2 });
    const rows = (
      await t.app.inject({ method: 'GET', url: `/api/imports/${s.id}/rows`, headers: HOST })
    ).json();
    expect(rows.rows[0]).toEqual(['04/12/2026', 'Dr A', '1042', 'HBMD038', '68.12']);
  });
});

describe('erreurs explicites', () => {
  it('refuse un fichier vide, sans données ou d’un autre format', async () => {
    const empty = await upload(t.app, '/api/imports', 'vide.csv', Buffer.from(''));
    expect([400, 422]).toContain(empty.statusCode);
    const noData = await upload(t.app, '/api/imports', 'entete.csv', Buffer.from('Date Acte;Praticien\r\n'));
    expect(noData.statusCode).toBe(422);
    expect(noData.json().error).toMatch(/aucune ligne de données/);
    const pdf = await upload(t.app, '/api/imports', 'rapport.pdf', Buffer.from('%PDF'));
    expect(pdf.statusCode).toBe(422);
    expect(pdf.json().error).toMatch(/CSV ou Excel/);
  });

  it('signale les colonnes indispensables manquantes sans refuser le fichier', async () => {
    const s = (
      await upload(t.app, '/api/imports', 'partiel.csv', Buffer.from('Date;Montant\r\n04/12/2026;10\r\n'))
    ).json<ImportSummary>();
    expect(s.missingRequired).toEqual(['praticien', 'patient', 'code']);
  });
});

describe('suivi des imports et correspondance des colonnes', () => {
  it('reconnaît un fichier déjà importé (même empreinte)', async () => {
    const buf = readFileSync(join(fixturesDir, 'cas.csv'));
    const first = (await upload(t.app, '/api/imports', 'cas.csv', buf)).json<ImportSummary>();
    expect(first.previouslyImportedAt).toBeNull();
    const again = (await upload(t.app, '/api/imports', 'cas-copie.csv', buf)).json<ImportSummary>();
    expect(again.previouslyImportedAt).not.toBeNull();
    const n = t.db.prepare('SELECT COUNT(*) AS n FROM imports').get() as { n: number };
    expect(n.n).toBe(2);
  });

  it('garde l’import courant et pagine les lignes', async () => {
    const s = (
      await upload(t.app, '/api/imports', 'reed.csv', readFileSync(join(fixturesDir, 'reed.csv')))
    ).json<ImportSummary>();
    const cur = await t.app.inject({ method: 'GET', url: '/api/imports/current', headers: HOST });
    expect(cur.json().id).toBe(s.id);
    const page = (
      await t.app.inject({ method: 'GET', url: `/api/imports/${s.id}/rows?offset=10&limit=5`, headers: HOST })
    ).json();
    expect(page).toMatchObject({ total: s.rowCount, offset: 10 });
    expect(page.rows).toHaveLength(5);
  });

  it('applique une correction manuelle de colonne, enregistrée par profil', async () => {
    const s = (
      await upload(t.app, '/api/imports', 'cas.csv', readFileSync(join(fixturesDir, 'cas.csv')))
    ).json<ImportSummary>();
    expect(s.fields.find((f) => f.key === 'base')?.header).toBe('BRSS facturé');
    const put = await t.app.inject({
      method: 'PUT',
      url: `/api/mappings/${s.profile}`,
      headers: HOST,
      payload: { overrides: { base: null, depass: 'BRSS facturé' } },
    });
    expect(put.statusCode).toBe(200);
    const after = (
      await t.app.inject({ method: 'GET', url: `/api/imports/${s.id}`, headers: HOST })
    ).json<ImportSummary>();
    expect(after.fields.find((f) => f.key === 'base')).toMatchObject({ header: null, manual: true });
    expect(after.fields.find((f) => f.key === 'depass')).toMatchObject({
      header: 'BRSS facturé',
      manual: true,
    });
  });

  it('n’enregistre en base que l’empreinte, des compteurs et les actes utiles à l’historique', async () => {
    await upload(t.app, '/api/imports', 'cas.csv', readFileSync(join(fixturesDir, 'cas.csv')));
    const row = t.db.prepare('SELECT * FROM imports').get() as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual([
      'centre_id',
      'file_name',
      'id',
      'imported_at',
      'in_history',
      'period_end',
      'period_start',
      'row_count',
      'sha256',
      'slot',
    ]);
    // Les actes versés dans l'historique ne gardent que les champs utiles aux contrôles
    // (pas de nom de patient, pas de mutuelle, pas de libellé…).
    const cols = (t.db.prepare('PRAGMA table_info(history_acts)').all() as { name: string }[]).map(
      (c) => c.name,
    );
    expect(cols).not.toContain('nom');
    expect(cols).not.toContain('amc');
    const acts = t.db.prepare('SELECT COUNT(*) AS n FROM history_acts').get() as { n: number };
    expect(acts.n).toBe(5);
  });
});
