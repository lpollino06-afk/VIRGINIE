/**
 * Identité de l'application, partagée par le serveur, le lanceur et le front.
 *
 * `APP_ID` est renvoyé par `/api/health` : `start.bat` s'en sert pour reconnaître
 * une instance déjà lancée (et ne pas en démarrer une seconde).
 */
export const APP_ID = 'controle-facturation-sante';
export const APP_NAME = 'Contrôle facturation santé';

/** Port HTTP par défaut (surchargeable par la variable d'environnement CFS_PORT). */
export const DEFAULT_PORT = 5178;

/** Nombre de ports suivants essayés si le port par défaut est occupé par un autre logiciel. */
export const PORT_FALLBACK_COUNT = 10;

/** Seule adresse d'écoute autorisée : la machine locale. */
export const LISTEN_HOST = '127.0.0.1';

/** En-tête HTTP qui porte le jeton local exigé par `POST /api/shutdown`. */
export const SHUTDOWN_TOKEN_HEADER = 'x-cfs-token';

/** Noms des fichiers techniques écrits dans le dossier de données. */
export const DATA_FILES = {
  database: 'cfs.sqlite',
  port: 'port.txt',
  pid: 'serveur.pid',
  token: 'jeton.txt',
  logsDir: 'logs',
  reportsDir: 'rapports',
  backupsDir: 'sauvegardes',
} as const;
