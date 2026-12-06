/**
 * Dépendances partagées par toutes les routes, injectées à la construction de l'application.
 * (Pas de singleton global : les tests construisent une application isolée.)
 *
 * Les services propres à un centre (import courant, historique, contrôle) s'obtiennent par
 * `scopeOf(req, ctx)` (voir routes/centreOf.ts).
 */
import type { AppPaths } from './config.js';
import type { Database } from './db/database.js';
import type { CentreRegistry } from './services/centres.js';
import type { RefsProvider } from './services/engineRefs.js';
import type { EventBus } from './services/events.js';
import type { Logger } from './services/logger.js';

export interface AppContext {
  db: Database;
  /** Centres suivis et leurs services (contenu des fichiers gardé en mémoire uniquement). */
  centres: CentreRegistry;
  refs: RefsProvider;
  events: EventBus;
  paths: AppPaths;
  logger: Logger;
  version: string;
  startedAt: string;
  /** Port réellement écouté (0 tant que le serveur n'a pas démarré). */
  getPort: () => number;
  /** Jeton local exigé par `POST /api/shutdown` (écrit dans le dossier de données). */
  shutdownToken: string;
  /** Arrêt propre du serveur. */
  requestShutdown: (reason: string) => void;
  /** Appelé après une modification des paramètres (surveillance du dossier, démarrage Windows…). */
  onSettingsChanged?: (keys: string[]) => void;
}
