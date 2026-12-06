import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ImportSummary } from '@cfs/shared';
import { createTestApp, upload, type TestApp } from './helpers.js';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

/** Export fictif au format Veasy : 25 000 lignes, 5 000 patients. */
function bigExport(rows: number): Buffer {
  const header =
    'N° dossier patient;Date de naissance;Date Acte;Praticien;Code Acte;Dents;Coefficient lettre clé;N° facture;Honoraire facturé;BRSS facturé;Nature';
  const codes = ['HBMD038', 'HBJD001', 'C', 'TO', 'HBLD634', 'AMI'];
  const lines = [header];
  for (let i = 0; i < rows; i++) {
    const code = codes[i % codes.length]!;
    lines.push(
      `${10000 + (i % 5000)};10/03/1980;${String(1 + (i % 28)).padStart(2, '0')}/11/2026;Dr ${i % 12};${code};${code.startsWith('HB') ? 36 : ''};${code === 'TO' ? 90 : ''};F${i};68,12;68,12;F`,
    );
  }
  return Buffer.from(lines.join('\r\n'), 'utf8');
}

describe('performance de l’import', () => {
  // L'import lance aussi le contrôle et l'ajout à l'historique : exigence du cahier des charges,
  // « 25 000 lignes contrôlées en moins de 3 s, historique compris ».
  it('importe, contrôle et historise 25 000 lignes en moins de 3 s', async () => {
    const buf = bigExport(25_000);
    const t0 = performance.now();
    const res = await upload(t.app, '/api/imports', 'gros-export.csv', buf);
    const ms = performance.now() - t0;
    expect(res.statusCode).toBe(200);
    const s = res.json<ImportSummary>();
    expect(s.rowCount).toBe(25_000);
    expect(s.stats.patients).toBe(5_000);
    expect(ms).toBeLessThan(3000);
  }, 20_000);
});
