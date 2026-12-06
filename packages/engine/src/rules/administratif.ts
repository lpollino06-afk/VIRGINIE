/**
 * Administratif (4 règles, désactivées par défaut) : champs obligatoires, NIR, date de naissance.
 * A2, A3, A4 : une seule fois par séance (dédoublonnage dans run.ts).
 */
import { fd } from '../context.js';
import { nirOk } from '../helpers.js';
import { rule, type RuleImpl } from './rule.js';

export const administratifRules: RuleImpl[] = [
  rule('A1', 'ligne', (ctx, emit) => {
    for (const r of ctx.rows) {
      const miss = (['date', 'praticien', 'patient', 'code'] as const).filter((k) =>
        k === 'date' ? !r.D : !r[k],
      );
      if (miss.length) emit(r, `Manquant : ${miss.join(', ')}`);
    }
  }),

  rule(
    'A2',
    'patient',
    (ctx, emit) => {
      if (!ctx.has('nir')) return;
      for (const r of ctx.rows) {
        if (!r.nir) emit(r, 'NIR non renseigné');
        else if (!nirOk(r.nir)) emit(r, `NIR ${r.nir} : format ou clé incorrects`);
      }
    },
    ['nir'],
  ),

  rule(
    'A3',
    'patient',
    (ctx, emit) => {
      if (!ctx.has('ddn')) return;
      for (const r of ctx.rows) {
        if (!r.B) emit(r, 'Date de naissance absente');
        else if (r.D && r.B > r.D) emit(r, 'Naissance postérieure aux soins');
      }
    },
    ['ddn'],
  ),

  rule(
    'A4',
    'patient',
    (ctx, emit) => {
      if (!ctx.has('ddn')) return;
      for (const r of ctx.rows) {
        if (!r.B || (r.D && r.B > r.D) || !nirOk(r.nir)) continue;
        const n = r.nir.replace(/\s/g, '');
        const year = Number(r.B.slice(0, 4));
        const month = Number(r.B.slice(5, 7));
        if (
          Number(n.slice(1, 3)) !== year % 100 ||
          (Number(n.slice(3, 5)) <= 12 && Number(n.slice(3, 5)) !== month)
        ) {
          emit(r, `NIR ${n.slice(0, 5)}… / né(e) le ${fd(r.B)}`);
        }
      }
    },
    ['ddn', 'nir'],
  ),
];
