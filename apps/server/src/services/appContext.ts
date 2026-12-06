/**
 * Assemblage des services du serveur (utilisé par le démarrage et par les tests).
 */
import type { AppPaths } from '../config.js';
import type { AppContext } from '../context.js';
import type { Database } from '../db/database.js';
import { CentreRegistry } from './centres.js';
import { RefsProvider } from './engineRefs.js';
import { EventBus } from './events.js';
import type { Logger } from './logger.js';

export function createServices(db: Database, paths: AppPaths, logger: Logger) {
  const refs = new RefsProvider(db, paths.seedDir);
  const events = new EventBus();
  const centres = new CentreRegistry({ db, refs, logger, paths });
  return { refs, events, centres } satisfies Partial<AppContext>;
}
