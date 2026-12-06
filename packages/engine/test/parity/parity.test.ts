/**
 * Parité avec le legacy et couverture des 163 règles.
 *
 * Les fichiers golden/*.json contiennent les points produits par le LEGACY sur chaque scénario
 * (générés par `npm run parity`, qui pilote le legacy dans Chromium). Ces tests vérifient, sans
 * navigateur, que le nouveau moteur produit exactement les mêmes points, puis que chaque règle a
 * un cas positif (patient « R+ ») et un cas négatif (patient « R- ») confirmés par le legacy.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RULES } from '../../src/index.js';

// Les règles propres à la refonte (Antécédents) n'existent pas dans le legacy : hors parité.
const LEGACY_IDS = RULES.filter((r) => r.origin === 'legacy').map((r) => [r.id]);
import { issueSignature, REPO, runScenario, type ParityIssue, type Scenario } from './harness.js';

const goldenDir = join(import.meta.dirname, 'golden');
const goldens = readdirSync(goldenDir)
  .filter((f) => f.endsWith('.json'))
  .map(
    (f) =>
      JSON.parse(readFileSync(join(goldenDir, f), 'utf8')) as { scenario: Scenario; issues: ParityIssue[] },
  );

describe('parité avec le legacy (résultats enregistrés)', () => {
  it('au moins 25 scénarios de parité sont enregistrés', () => {
    expect(goldens.length).toBeGreaterThanOrEqual(25);
  });

  it.each(goldens.map((g) => [g.scenario.name, g] as const))(
    '%s : mêmes règles, mêmes lignes, mêmes messages',
    (_n, g) => {
      const engine = runScenario(g.scenario).map(issueSignature).sort();
      const legacy = g.issues.map(issueSignature).sort();
      expect(engine).toEqual(legacy);
    },
  );

  it('mêmes gravités que le legacy', () => {
    for (const g of goldens) {
      const sev = new Map(runScenario(g.scenario).map((i) => [issueSignature(i), i.sev]));
      for (const i of g.issues) expect(sev.get(issueSignature(i)), issueSignature(i)).toBe(i.sev);
    }
  });
});

/** Patients présents dans les exports du jour de tous les scénarios. */
const patientsInScenarios = new Set(
  goldens.flatMap((g) =>
    readFileSync(join(REPO, g.scenario.today), 'utf8')
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.split(';'))
      .flatMap((cells) => cells.filter((c) => /^[A-Z]+\d+[+-]$/.test(c))),
  ),
);
const allIssues = goldens.flatMap((g) => g.issues);

describe('couverture des 163 règles (vérité : legacy)', () => {
  // S11 n'est évaluée que sans référentiel CCAM : son cas positif est testé dans rules.test.ts.
  const positiveExceptions = new Set(['S11']);

  it.each(LEGACY_IDS)('%s : se déclenche sur son cas positif', (id) => {
    if (positiveExceptions.has(id)) return;
    expect(
      allIssues.some((i) => i.id === id && i.patient === `${id}+`),
      `aucun point ${id} pour le patient ${id}+`,
    ).toBe(true);
  });

  it.each(LEGACY_IDS)('%s : ne se déclenche pas sur son cas négatif', (id) => {
    expect(patientsInScenarios.has(`${id}-`), `aucun patient ${id}- dans les scénarios`).toBe(true);
    expect(
      allIssues.some((i) => i.id === id && i.patient === `${id}-`),
      `point ${id} inattendu pour ${id}-`,
    ).toBe(false);
  });
});
