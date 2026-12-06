/**
 * Surveillance des dossiers d'exports (chokidar), un dossier par centre : chaque nouvel export
 * (CSV, TXT, XLSX, XLS) est importé et contrôlé automatiquement dans son centre ; les navigateurs
 * ouverts sont prévenus (SSE). Au démarrage, le dernier export de chaque dossier est contrôlé
 * s'il n'a pas encore été vu.
 *
 * Créneau d'un extract automatique : le premier créneau du jour encore à faire (mi-journée,
 * sinon fin de journée).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import type { ExtractSlot } from '@cfs/shared';
import type { Database } from '../db/database.js';
import type { CentreRegistry, CentreScope } from './centres.js';
import type { EventBus } from './events.js';
import type { Logger } from './logger.js';
import { getRaw, getSettings, setRaw } from './settings.js';

const ACCEPTED = /\.(csv|txt|xlsx|xls)$/i;
const LAST_KEY = 'watchLastMtime';

export class FolderWatcher {
  private watchers: FSWatcher[] = [];
  private busy = Promise.resolve();

  constructor(
    private readonly deps: {
      db: Database;
      centres: CentreRegistry;
      events: EventBus;
      logger: Logger;
    },
  ) {}

  get active(): boolean {
    return this.watchers.length > 0;
  }

  async restart(): Promise<void> {
    await this.stop();
    for (const centre of this.deps.centres.list()) {
      const s = getSettings(this.deps.db, centre.id);
      const dir = s.exportsDir.trim();
      if (!s.watchEnabled || !dir) continue;
      if (!existsSync(dir)) {
        this.deps.events.emit({
          type: 'watch-error',
          message: `${centre.name} : dossier d’exports introuvable (${dir})`,
        });
        this.deps.logger.warn('Dossier d’exports surveillé introuvable');
        continue;
      }
      const scope = this.deps.centres.scope(centre.id);
      const w = chokidar.watch(dir, {
        depth: 0,
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 200 },
      });
      const onFile = (file: string): void => {
        if (ACCEPTED.test(file)) this.queue(scope, file);
      };
      w.on('add', onFile)
        .on('change', onFile)
        .on('error', (e) => this.deps.logger.error('Surveillance du dossier', e));
      this.watchers.push(w);
      this.controlLatest(scope, dir);
    }
    if (this.watchers.length)
      this.deps.logger.info(`Surveillance des dossiers d’exports activée (${this.watchers.length})`);
  }

  async stop(): Promise<void> {
    await Promise.all(this.watchers.map((w) => w.close()));
    this.watchers = [];
  }

  /** Contrôle le dernier export du dossier s'il est plus récent que le dernier contrôlé. */
  private controlLatest(scope: CentreScope, dir: string): void {
    let best: { file: string; mtime: number } | null = null;
    for (const name of readdirSync(dir)) {
      if (!ACCEPTED.test(name)) continue;
      const file = join(dir, name);
      const st = statSync(file);
      if (st.isFile() && (!best || st.mtimeMs > best.mtime)) best = { file, mtime: st.mtimeMs };
    }
    const last = Number(getRaw(this.deps.db, scope.id, LAST_KEY) ?? 0);
    if (best && best.mtime > last) this.queue(scope, best.file);
  }

  /** Les fichiers sont traités un par un, dans l'ordre d'arrivée. */
  private queue(scope: CentreScope, file: string): void {
    this.busy = this.busy.then(() => this.handle(scope, file)).catch(() => undefined);
  }

  /** Premier créneau du jour encore à faire pour ce centre. */
  private nextSlot(centreId: number): ExtractSlot {
    const today = this.deps.centres.dashboard().centres.find((c) => c.id === centreId);
    return today?.slots.midi ? 'soir' : 'midi';
  }

  private async handle(scope: CentreScope, file: string): Promise<void> {
    try {
      const st = statSync(file);
      const buf = readFileSync(file);
      scope.imports.importFile(buf, basename(file), this.nextSlot(scope.id));
      const view = scope.controls.runImport(undefined, { auto: true });
      setRaw(this.deps.db, scope.id, LAST_KEY, JSON.stringify(st.mtimeMs));
      this.deps.events.emit({
        type: 'control',
        centreId: scope.id,
        fileName: basename(file),
        bloq: view.summary.counts.bloq,
        alerte: view.summary.counts.alerte,
        auto: true,
      });
    } catch (err) {
      this.deps.logger.error('Contrôle automatique impossible', err);
      this.deps.events.emit({
        type: 'watch-error',
        message: `${basename(file)} : ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
}
