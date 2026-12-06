/**
 * Référentiels : versions, recherche CCAM / NGAP, tarifs NGAP datés, plafonds HLF, tarifs C2S,
 * import d'une nouvelle CCAM (fichier ameli).
 */
import type { FastifyInstance } from 'fastify';
import Papa from 'papaparse';
import { z } from 'zod';
import { tariffInputSchema, type CcamImportResult } from '@cfs/shared';
import type { AppContext } from '../context.js';
import { backupDatabase } from '../services/backup.js';
import { decodeText } from '../services/import/decode.js';
import { readLargestSheetGrid } from '../services/import/xlsx.js';
import { CcamFormatError, convertCcamGrid } from '../services/referentiels/ccamXls.js';
import {
  addUserTariff,
  c2sList,
  c2sOdfList,
  deleteUserTariff,
  hlfList,
  refVersions,
  searchCcam,
  searchNgap,
  tariffs,
} from '../services/referentiels/queries.js';
import { loadTypes, storeCcam } from '../services/referentiels/seed.js';
import { fileNameFrom } from './imports.js';

const searchQuery = z.object({
  q: z.string().max(200).default(''),
  limit: z.coerce.number().int().min(1).max(500).default(150),
});

export async function referentielRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  app.get('/api/ref/versions', async () => refVersions(ctx.db));

  app.get('/api/ref/ccam', async (req) => {
    const { q, limit } = searchQuery.parse(req.query);
    return searchCcam(ctx.db, q, limit);
  });

  app.get('/api/ref/ngap', async (req) => {
    const { q, limit } = searchQuery.parse(req.query);
    return searchNgap(ctx.db, q, limit);
  });

  app.get('/api/ref/tarifs-ngap', async () => tariffs(ctx.db));

  app.post('/api/ref/tarifs-ngap', async (req) => {
    addUserTariff(ctx.db, tariffInputSchema.parse(req.body ?? {}));
    ctx.refs.invalidate();
    return tariffs(ctx.db);
  });

  app.delete<{ Params: { code: string; date: string } }>(
    '/api/ref/tarifs-ngap/:code/:date',
    async (req, reply) => {
      const deleted = deleteUserTariff(ctx.db, req.params.code, req.params.date);
      ctx.refs.invalidate();
      if (!deleted) {
        return reply
          .code(404)
          .send({ error: 'Seuls les tarifs saisis par le centre peuvent être supprimés.' });
      }
      return tariffs(ctx.db);
    },
  );

  app.get('/api/ref/hlf', async () => hlfList(ctx.db));
  app.get('/api/ref/c2s', async () => c2sList(ctx.db));
  app.get('/api/ref/c2s-odf', async () => c2sOdfList(ctx.db));

  /** Nouvelle CCAM : fichier Excel d'ameli (ou CSV), remplace la CCAM en base après sauvegarde. */
  app.post('/api/ref/ccam/import', async (req, reply): Promise<CcamImportResult | void> => {
    const body = req.body;
    if (!Buffer.isBuffer(body)) return reply.code(400).send({ error: 'Aucun fichier reçu.' });
    const fileName = fileNameFrom(req.headers['x-file-name']);
    let grid: unknown[][];
    try {
      if (/\.xlsx?$/i.test(fileName)) grid = readLargestSheetGrid(body);
      else if (/\.(csv|txt)$/i.test(fileName)) {
        const { text } = decodeText(body);
        grid = Papa.parse<string[]>(text, { delimiter: '' }).data;
      } else {
        return reply
          .code(422)
          .send({ error: 'Importez le fichier CCAM d’ameli au format Excel (.xls, .xlsx) ou CSV.' });
      }
    } catch {
      return reply.code(422).send({ error: `Le fichier « ${fileName} » ne peut pas être lu.` });
    }
    try {
      const { data, inferredTypes } = convertCcamGrid(grid, loadTypes(ctx.paths.seedDir), fileName);
      if (!data.v) data.v = new Date().toISOString().slice(0, 10);
      backupDatabase(ctx.db, ctx.paths.backupsDir, 'avant-import-ccam');
      const count = storeCcam(ctx.db, data, 'user');
      ctx.refs.invalidate();
      const codes = Object.values(data.codes);
      ctx.logger.info(`CCAM importée : v${data.v}, ${count} codes, ${inferredTypes} types d'actes déduits`);
      return {
        version: data.v,
        effectiveDate: data.date || null,
        count,
        tariffed: codes.filter((c) => c[1] !== null).length,
        priorAgreement: codes.filter((c) => c[4].includes('A')).length,
        conditional: codes.filter((c) => c[4].includes('R')).length,
        inferredTypes,
      };
    } catch (err) {
      if (err instanceof CcamFormatError) return reply.code(422).send({ error: err.message });
      throw err;
    }
  });
}
