/**
 * Forme commune des règles. Chaque règle reçoit le contexte et émet des points (ligne + message).
 * Gravité, activation et dédoublonnage sont appliqués par run.ts, jamais ici.
 */
import type { FieldKey } from '@cfs/shared';
import type { RuleScope } from '../model.js';
import type { Draft, Row, RuleContext } from '../context.js';

export type Emit = (row: Row, msg: string) => void;

export interface RuleImpl {
  id: string;
  scope: RuleScope;
  /** Colonnes sans lesquelles la règle ne peut rien évaluer (affichées dans « Données importées »). */
  needs?: readonly FieldKey[];
  check(ctx: RuleContext): Draft[];
}

/** Déclare une règle à partir d'une fonction qui émet ses points. */
export function rule(
  id: string,
  scope: RuleScope,
  body: (ctx: RuleContext, emit: Emit) => void,
  needs?: readonly FieldKey[],
): RuleImpl {
  return {
    id,
    scope,
    needs,
    check(ctx) {
      const out: Draft[] = [];
      body(ctx, (row, msg) => out.push({ id, row, msg }));
      return out;
    },
  };
}

/** Règle dont les points sont calculés en amont (appariement des avoirs, branche devis). */
export const derived = (id: string, scope: RuleScope, pick: (ctx: RuleContext) => Draft[]): RuleImpl => ({
  id,
  scope,
  check: (ctx) => pick(ctx).filter((d) => d.id === id),
});

/** Codes de la séance et test de présence. */
export const codesOf = (g: Row[]): { cds: string[]; has: (c: string) => boolean } => {
  const cds = g.map((x) => x.code);
  return { cds, has: (c) => cds.includes(c) };
};
