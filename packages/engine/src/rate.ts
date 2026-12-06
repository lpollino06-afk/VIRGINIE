/**
 * Taux d'association déduit du montant (legacy `rateOf`) :
 * tarif × (taux + modificateurs en %) + modificateurs à montant fixe.
 * Sans modificateur porté, devine un modificateur implicite (N, 9, N+9, E).
 */
import type { CcamEntry, Referentiels } from './refs.js';
import { num } from './values.js';

export interface RateResult {
  /** Taux : 1, 0,5 ou 0,75 ; null si aucun ne correspond. */
  k: number | null;
  /** Modificateurs implicites devinés (null si la ligne porte des modificateurs ou sans correspondance). */
  kMod: string[] | null;
}

const IMPLICIT: [number, string[]][] = [
  [0, []],
  [0.157, ['N']],
  [0.3, ['9']],
  [0.457, ['N', '9']],
  [0.49, ['E']],
];

export function rateOf(
  r: { base: string; montant: string; mods: string[] },
  f: CcamEntry,
  refs: Referentiels,
): RateResult {
  const b = num(r.base) ?? num(r.montant);
  if (b === null || !f.tarif) return { k: null, kMod: null };
  const t = f.tarif;
  const fix = r.mods.reduce((a, m) => a + (refs.l.modificateursMontantFixe[m] || 0), 0);
  const pc = r.mods.reduce((a, m) => a + (refs.l.modificateursPourcentage[m] || 0), 0);
  const cand: [number, string[]][] = r.mods.length ? [[pc, []]] : IMPLICIT;
  for (const k of [1, 0.5, 0.75]) {
    for (const [p, im] of cand) {
      if (Math.abs(b - (t * k + t * p + fix)) < 0.02 || Math.abs(b - (t * (1 + p) + fix) * k) < 0.02) {
        return { k, kMod: r.mods.length ? null : im };
      }
    }
  }
  return { k: null, kMod: null };
}
