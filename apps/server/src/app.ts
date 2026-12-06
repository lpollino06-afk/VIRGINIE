/**
 * Construction de l'application Fastify (sans démarrer l'écoute).
 * Séparée de `index.ts` pour être testée avec `app.inject()`.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import type { AppContext } from './context.js';
import { registerSecurity } from './security.js';
import { CentreNotFoundError } from './services/centres.js';
import { systemRoutes } from './routes/system.js';
import { settingsRoutes } from './routes/settings.js';
import { importRoutes } from './routes/imports.js';
import { referentielRoutes } from './routes/referentiels.js';
import { controlRoutes } from './routes/controls.js';
import { historyRoutes } from './routes/history.js';
import { antecedentRoutes } from './routes/antecedents.js';
import { ruleRoutes } from './routes/rules.js';
import { verifyRoutes } from './routes/verify.js';
import { systemExtraRoutes } from './routes/systemExtra.js';

export interface BuildOptions {
  /** Origines du serveur de développement Vite (jamais en production). */
  devOrigins?: string[];
}

export async function buildApp(ctx: AppContext, opts: BuildOptions = {}): Promise<FastifyInstance> {
  // Le journal de Fastify est désactivé : on journalise nous-mêmes, sans donnée patient.
  const app = Fastify({ logger: false, bodyLimit: 200 * 1024 * 1024, trustProxy: false });

  registerSecurity(app, { getPort: ctx.getPort, extraOrigins: opts.devOrigins });

  // Fichiers envoyés bruts (exports, CCAM) : reçus en Buffer.
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_req, body, done) =>
    done(null, body),
  );

  // Journal technique : méthode, MODÈLE de route (jamais l'URL réelle qui pourrait contenir
  // un n° de dossier), code HTTP et durée.
  app.addHook('onResponse', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return;
    const route = req.routeOptions.url ?? 'route inconnue';
    ctx.logger.info(`${req.method} ${route} ${reply.statusCode} ${Math.round(reply.elapsedTime)} ms`);
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof CentreNotFoundError) return reply.code(404).send({ error: err.message });
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.code(400).send({
        error: 'Données envoyées invalides.',
        detail: first ? `${first.path.join('.') || 'valeur'} : ${first.message}` : undefined,
      });
    }
    const status =
      typeof (err as { statusCode?: number }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    if (status >= 500) ctx.logger.error(`Erreur sur ${req.method} ${req.routeOptions.url ?? '?'}`, err);
    return reply.code(status).send({
      error:
        status >= 500
          ? 'Erreur interne du serveur. Le détail est dans le journal (À propos).'
          : 'Requête refusée.',
    });
  });

  await app.register(async (api) => systemRoutes(api, ctx));
  await app.register(async (api) => settingsRoutes(api, ctx));
  await app.register(async (api) => importRoutes(api, ctx));
  await app.register(async (api) => referentielRoutes(api, ctx));
  await app.register(async (api) => controlRoutes(api, ctx));
  await app.register(async (api) => historyRoutes(api, ctx));
  await app.register(async (api) => antecedentRoutes(api, ctx));
  await app.register(async (api) => ruleRoutes(api, ctx));
  await app.register(async (api) => verifyRoutes(api, ctx));
  await app.register(async (api) => systemExtraRoutes(api, ctx));

  // Front compilé servi en statique ; toute URL non-API renvoie index.html (routage côté navigateur).
  const webDir = ctx.paths.webDir;
  if (webDir) {
    await app.register(fastifyStatic, {
      root: webDir,
      index: ['index.html'],
      wildcard: false,
      cacheControl: false, // en-têtes de cache posés ci-dessous, fichier par fichier
      setHeaders: (res, path) => {
        // Les fichiers de assets/ ont une empreinte dans leur nom : cache longue durée.
        if (/[\\/]assets[\\/]/.test(path))
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'no-cache');
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.method !== 'GET' || !webDir) {
      return reply.code(404).send({ error: 'Ressource introuvable.' });
    }
    return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
  });

  return app;
}
