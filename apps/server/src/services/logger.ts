/**
 * Journal technique du serveur : un fichier par jour dans `logs/`, 10 fichiers au maximum.
 *
 * RGPD : on n'écrit JAMAIS de donnée patient (nom, n° de dossier, NIR, actes…).
 * Seulement des identifiants techniques : route, code HTTP, durée, numéro de ligne, compteurs.
 */
import { appendFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface RecentError {
  at: string;
  message: string;
}

const MAX_LOG_FILES = 10;
const MAX_RECENT_ERRORS = 50;
const FILE_PREFIX = 'serveur-';

export class Logger {
  private currentDay = '';
  private readonly recent: RecentError[] = [];

  constructor(
    private readonly logsDir: string,
    private readonly echo = false,
  ) {}

  info(message: string): void {
    this.write('INFO', message);
  }

  warn(message: string): void {
    this.write('WARN', message);
  }

  error(message: string, err?: unknown): void {
    const detail = err instanceof Error ? ` — ${err.message}` : err ? ` — ${String(err)}` : '';
    const full = message + detail;
    this.recent.unshift({ at: new Date().toISOString(), message: full });
    this.recent.length = Math.min(this.recent.length, MAX_RECENT_ERRORS);
    this.write('ERROR', full + (err instanceof Error && err.stack ? `\n${err.stack}` : ''));
  }

  /** Dernières erreurs (affichées dans « À propos »). */
  recentErrors(): RecentError[] {
    return [...this.recent];
  }

  private write(level: LogLevel, message: string): void {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    if (day !== this.currentDay) {
      this.currentDay = day;
      this.prune();
    }
    const line = `${now.toISOString()} ${level.padEnd(5)} ${message}\n`;
    try {
      appendFileSync(join(this.logsDir, `${FILE_PREFIX}${day}.log`), line, 'utf8');
    } catch {
      // Un journal inaccessible ne doit jamais faire tomber le serveur.
    }
    if (this.echo) process.stdout.write(line);
  }

  /** Conserve les 10 fichiers journaux les plus récents. */
  private prune(): void {
    try {
      const files = readdirSync(this.logsDir)
        .filter((f) => f.startsWith(FILE_PREFIX) && f.endsWith('.log'))
        .sort()
        .reverse();
      for (const f of files.slice(MAX_LOG_FILES)) rmSync(join(this.logsDir, f), { force: true });
    } catch {
      // ignoré
    }
  }
}
