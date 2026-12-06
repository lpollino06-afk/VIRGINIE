// Parité legacy ↔ nouveau moteur sur les scénarios de fixtures/nouveau/scenarios.json.
//
// Pour chaque scénario :
//   1. le legacy (legacy/controle-facturation.html, NON modifié) est chargé dans Chromium,
//      servi par un petit serveur HTTP local ; SheetJS est fourni localement, tout le reste
//      d'Internet est bloqué ; les 163 règles sont activées (paramètres du legacy, localStorage) ;
//   2. les exports « past » sont versés dans l'historique, puis l'export « today » est contrôlé ;
//   3. les points sont récupérés par le bouton « Copier les anomalies (CSV) » ;
//   4. le nouveau moteur est exécuté sur les mêmes fichiers ; les deux résultats doivent être identiques
//      (règle, ligne et message).
// Les résultats du legacy sont enregistrés dans packages/engine/test/parity/golden/ (tests unitaires).
//
// Usage : node scripts/legacy-parity.mjs [--scenario nom] [--verbose]
/* global window, document -- fonctions exécutées dans la page du legacy (Playwright) */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { tsImport } from 'tsx/esm/api';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const only = args.includes('--scenario') ? args[args.indexOf('--scenario') + 1] : null;
const verbose = args.includes('--verbose');
const goldenDir = join(root, 'packages', 'engine', 'test', 'parity', 'golden');
mkdirSync(goldenDir, { recursive: true });

const catalogue = JSON.parse(readFileSync(join(root, 'docs', 'catalogue-regles.json'), 'utf8')).regles;
const idByLabel = new Map(catalogue.map((r) => [`${r.libelle}|${r.source}`, r.id]));
const SEV = { Bloquant: 'bloq', Alerte: 'alerte', Info: 'info' };
const xlsxPath = createRequire(join(root, 'apps', 'server', 'package.json')).resolve(
  'xlsx/dist/xlsx.full.min.js',
);

// --- Serveur HTTP local du legacy ---------------------------------------------------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const file = join(root, 'legacy', decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(join(root, 'legacy')) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res
    .writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
    .end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// --- Lecture du CSV « Copier les anomalies » du legacy -------------------------------------
function parseLegacyCsv(text) {
  const rows = [];
  for (const line of text.split('\r\n').slice(1)) {
    if (!line) continue;
    const cells = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            cur += '"';
            i++;
          } else q = false;
        } else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ';') {
        cells.push(cur);
        cur = '';
      } else cur += ch;
    }
    cells.push(cur);
    const [ligne, dossier, , , , , gravite, , controle, detail, reference] = cells;
    const id = idByLabel.get(`${controle}|${reference}`);
    if (!id) throw new Error(`Règle introuvable pour « ${controle} »`);
    rows.push({ id, line: Number(ligne), patient: dossier, sev: SEV[gravite], msg: detail });
  }
  return rows;
}

// Toutes les règles désactivées par défaut sont réactivées avec leur gravité du catalogue.
const ruleOv = Object.fromEntries(
  catalogue.filter((r) => !r.actif_par_defaut).map((r) => [r.id, { sev: r.gravite }]),
);

async function runLegacy(browser, sc) {
  const context = await browser.newContext({ locale: 'fr-FR' });
  await context.addInitScript((ov) => {
    localStorage.setItem('cfs-params', JSON.stringify({ ruleOv: ov, histAuto: false }));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (t) => (window.__copied = t) },
    });
  }, ruleOv);
  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (url.includes('cdnjs.cloudflare.com/ajax/libs/xlsx')) {
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(xlsxPath, 'utf8') });
    }
    return route.abort();
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/controle-facturation.html`);
  await page.waitForFunction(() => /codes/.test(document.querySelector('#ccN')?.textContent ?? ''), null, {
    timeout: 30_000,
  });
  if (sc.past?.length) {
    await page.setInputFiles(
      '#hFiles',
      sc.past.map((p) => join(root, p)),
    );
    await page.waitForFunction(
      () => /importé|Aucun acte/.test(document.querySelector('#hMsg')?.textContent ?? ''),
      null,
      { timeout: 30_000 },
    );
  }
  await page.setInputFiles('#file', join(root, sc.today));
  await page.waitForFunction(
    () => /Contrôle effectué/.test(document.querySelector('#tm')?.textContent ?? ''),
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1000); // fin de histAttach (relance avec l'historique)
  await page.click('#copyIss');
  const csv = await page.evaluate(() => window.__copied ?? '');
  await context.close();
  if (errors.length) throw new Error(`Erreur JavaScript du legacy : ${errors.join(' / ')}`);
  return parseLegacyCsv(csv);
}

// --- Exécution ------------------------------------------------------------------------------
const { runScenario, issueSignature } = await tsImport(
  '../packages/engine/test/parity/harness.ts',
  import.meta.url,
);
const manifest = JSON.parse(readFileSync(join(root, 'fixtures', 'nouveau', 'scenarios.json'), 'utf8'));
const scenarios = manifest.scenarios.filter((s) => !only || s.name === only);

const browser = await chromium.launch();
let failures = 0;
let total = 0;
console.log(`\n▶ Parité legacy ↔ moteur sur ${scenarios.length} scénario(s)\n`);
for (const sc of scenarios) {
  const legacy = await runLegacy(browser, sc);
  const engine = runScenario(sc);
  const sort = (a, b) => a.line - b.line || a.id.localeCompare(b.id) || a.msg.localeCompare(b.msg);
  writeFileSync(
    join(goldenDir, `${sc.name}.json`),
    JSON.stringify({ scenario: sc, issues: [...legacy].sort(sort) }, null, 1) + '\n',
  );
  const L = new Set(legacy.map(issueSignature));
  const E = new Set(engine.map(issueSignature));
  const missing = [...L].filter((s) => !E.has(s));
  const extra = [...E].filter((s) => !L.has(s));
  total += legacy.length;
  if (missing.length || extra.length) {
    failures++;
    console.log(
      `✘ ${sc.name} : ${legacy.length} points legacy, ${missing.length} manquants, ${extra.length} en trop`,
    );
    for (const m of missing.slice(0, verbose ? 999 : 8)) console.log(`    − legacy seul : ${m}`);
    for (const m of extra.slice(0, verbose ? 999 : 8)) console.log(`    + moteur seul : ${m}`);
  } else {
    console.log(`✔ ${sc.name} : ${legacy.length} points identiques`);
  }
}
await browser.close();
server.close();
console.log(
  failures
    ? `\n✘ Parité : ${failures} scénario(s) en écart\n`
    : `\n✔ Parité 100 % : ${total} points identiques sur ${scenarios.length} scénarios\n`,
);
process.exitCode = failures ? 1 : 0;
