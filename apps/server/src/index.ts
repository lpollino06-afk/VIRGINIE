/**
 * Point d'entrée du serveur local.
 *
 * Étapes : dossiers de données → journal → base SQLite (sauvegarde + migrations) →
 * vérification d'instance unique → écoute sur 127.0.0.1 (port 5178 ou suivants) →
 * écriture de port.txt / serveur.pid / jeton.txt.
 */
import { APP_NAME, LISTEN_HOST, PORT_FALLBACK_COUNT } from '@cfs/shared';
import { buildApp } from './app.js';
import { APP_VERSION, resolveBasePort, resolvePaths } from './config.js';
import type { AppContext } from './context.js';
import { databaseExists, migrate, openDatabase } from './db/database.js';
import { dailyBackup } from './services/backup.js';
import {
  findRunningInstance,
  newToken,
  removeInstanceFiles,
  writeInstanceFiles,
} from './services/instance.js';
import { Logger } from './services/logger.js';
import { createServices } from './services/appContext.js';
import { loadSeeds } from './services/referentiels/seed.js';
import { getGlobalSettings, getSettings } from './services/settings.js';
import { FolderWatcher } from './services/watcher.js';
import { setStartWithWindows } from './services/windows.js';

async function main(): Promise<void> {
  const isDev = process.env.CFS_DEV === '1';
  const paths = resolvePaths();
  const logger = new Logger(paths.logsDir, isDev);
  logger.info(`Démarrage de ${APP_NAME} ${APP_VERSION} (Node ${process.version}, pid ${process.pid})`);

  process.on('uncaughtException', (err) => logger.error('Exception non interceptée', err));
  process.on('unhandledRejection', (err) => logger.error('Promesse rejetée non interceptée', err));

  const basePort = resolveBasePort();
  const running = await findRunningInstance(basePort, paths.portFile);
  if (running) {
    logger.warn(`Une instance tourne déjà sur le port ${running.port} : arrêt de ce second serveur.`);
    process.exitCode = 0;
    return;
  }

  // Base de données : sauvegarde du jour, puis migrations (avec sauvegarde préalable).
  const firstLaunch = !databaseExists(paths.databaseFile);
  const db = openDatabase(paths.databaseFile);
  if (!firstLaunch) {
    const daily = dailyBackup(db, paths.backupsDir);
    if (daily) logger.info(`Sauvegarde quotidienne : ${daily}`);
  }
  const report = migrate(db, { backupsDir: paths.backupsDir, logger });
  logger.info(`Schéma de la base : version ${report.to}${firstLaunch ? ' (premier lancement)' : ''}`);
  loadSeeds(db, paths.seedDir, logger);

  // Purge de l'historique de chaque centre au-delà de sa durée de conservation (5 ans par défaut).
  const services = createServices(db, paths, logger);
  for (const scope of services.centres.all()) {
    const years = getSettings(db, scope.id).historyRetentionYears;
    const purged = scope.history.purgeOlderThan(years);
    if (purged) logger.info(`Historique : ${purged} actes de plus de ${years} ans purgés`);
  }

  let port = 0;
  let shuttingDown = false;
  let lastActivity = Date.now();
  const token = newToken();
  const watcher = new FolderWatcher({ db, centres: services.centres, events: services.events, logger });

  const ctx: AppContext = {
    db,
    ...services,
    paths,
    logger,
    version: APP_VERSION,
    startedAt: new Date().toISOString(),
    getPort: () => port,
    shutdownToken: token,
    requestShutdown: (reason) => void shutdown(reason),
    onSettingsChanged: (keys) => {
      if (keys.some((k) => k === 'watchEnabled' || k === 'exportsDir')) void watcher.restart();
      if (keys.includes('startWithWindows')) {
        try {
          setStartWithWindows(paths.appRoot, getGlobalSettings(db).startWithWindows);
        } catch (err) {
          logger.error('Démarrage avec Windows', err);
        }
      }
    },
  };

  const devOrigins = isDev ? ['http://127.0.0.1:5173', 'http://localhost:5173'] : [];
  const app = await buildApp(ctx, { devOrigins });
  // Activité de l'utilisateur (pour l'arrêt automatique) : toute requête sauf les vérifications d'état.
  app.addHook('onRequest', async (req) => {
    if (req.url !== '/api/health' && req.url !== '/api/events') lastActivity = Date.now();
  });

  async function shutdown(reason: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Arrêt du serveur : ${reason}`);
    removeInstanceFiles(paths);
    void watcher.stop();
    // Laisse le temps à la réponse HTTP de partir avant de fermer.
    setTimeout(async () => {
      try {
        await app.close();
        db.close();
      } finally {
        process.exit(0);
      }
    }, 150);
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  // Port : le premier libre entre base et base+10 (un autre logiciel peut occuper le port par défaut).
  for (let candidate = basePort; candidate <= basePort + PORT_FALLBACK_COUNT; candidate++) {
    try {
      port = candidate;
      await app.listen({ host: LISTEN_HOST, port: candidate });
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'EADDRINUSE' && code !== 'EACCES') throw err;
      logger.warn(`Port ${candidate} indisponible (${code}), essai du suivant.`);
      port = 0;
    }
  }
  if (!port) {
    logger.error(`Aucun port libre entre ${basePort} et ${basePort + PORT_FALLBACK_COUNT}.`);
    db.close();
    process.exit(1);
  }

  writeInstanceFiles(paths, port, token);
  logger.info(`Serveur prêt : http://${LISTEN_HOST}:${port} (données : ${paths.dataDir})`);
  if (!paths.webDir) logger.warn('Front non construit : lancez « npm run build » (ou « npm run dev »).');

  // Surveillance du dossier d'exports (contrôle du dernier export au démarrage).
  await watcher.restart();

  // Arrêt automatique après N heures sans utilisation (option des Paramètres).
  setInterval(() => {
    const hours = getGlobalSettings(db).autoStopHours;
    if (hours > 0 && Date.now() - lastActivity > hours * 3_600_000)
      void shutdown(`aucune utilisation depuis ${hours} h`);
  }, 5 * 60_000).unref();
}

main().catch((err: unknown) => {
  // Dernier recours : l'erreur part dans la console (redirigée vers logs/console.log par le lanceur).
  console.error('Échec du démarrage du serveur :', err);
  process.exit(1);
});
