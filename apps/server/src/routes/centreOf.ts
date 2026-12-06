/**
 * Centre concerné par une requête : en-tête `x-cfs-centre` (appels de l'interface) ou paramètre
 * `?centre=` (téléchargements et flux d'événements, qui ne peuvent pas poser d'en-tête).
 * Sans précision, c'est le premier centre de la liste.
 */
import type { FastifyRequest } from 'fastify';
import { CENTRE_HEADER } from '@cfs/shared';
import type { AppContext } from '../context.js';
import { CentreNotFoundError, type CentreScope } from '../services/centres.js';

export function centreIdOf(req: FastifyRequest, ctx: AppContext): number {
  const header = req.headers[CENTRE_HEADER];
  const query = (req.query as Record<string, unknown> | undefined)?.centre;
  const raw = Array.isArray(header) ? header[0] : (header ?? query);
  if (raw === undefined || raw === '') return ctx.centres.defaultId();
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0 || !ctx.centres.exists(id)) throw new CentreNotFoundError();
  return id;
}

export const scopeOf = (req: FastifyRequest, ctx: AppContext): CentreScope =>
  ctx.centres.scope(centreIdOf(req, ctx));
