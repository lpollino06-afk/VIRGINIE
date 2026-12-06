import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LEGACY_CATEGORIES, SEVERITY_LABELS } from '../src/model.js';

// Le catalogue officiel des 163 règles doit rester cohérent avec les catégories du moteur.
const catalogue = JSON.parse(
  readFileSync(new URL('../../../docs/catalogue-regles.json', import.meta.url), 'utf8'),
) as { nombre: number; regles: { id: string; categorie: string; gravite: string }[] };

describe('modèle du moteur', () => {
  it('connaît toutes les catégories du catalogue', () => {
    const cats = new Set(catalogue.regles.map((r) => r.categorie));
    for (const c of cats) expect(LEGACY_CATEGORIES).toContain(c);
    expect(cats.size).toBe(LEGACY_CATEGORIES.length);
  });

  it('connaît toutes les gravités du catalogue', () => {
    for (const r of catalogue.regles) expect(Object.keys(SEVERITY_LABELS)).toContain(r.gravite);
  });

  it('le catalogue compte 163 règles aux identifiants uniques', () => {
    expect(catalogue.regles).toHaveLength(163);
    expect(new Set(catalogue.regles.map((r) => r.id)).size).toBe(163);
  });
});
