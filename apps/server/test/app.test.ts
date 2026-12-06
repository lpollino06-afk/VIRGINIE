import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { APP_ID, SHUTDOWN_TOKEN_HEADER } from '@cfs/shared';
import { currentSchemaVersion, migrate, type Database } from '../src/db/database.js';
import { LATEST_SCHEMA_VERSION, type Migration } from '../src/db/migrations.js';
import { createTestApp, HOST, PORT, type TestApp } from './helpers.js';

let t: TestApp;
let dir: string;
let db: Database;
let app: FastifyInstance;
let shutdownReasons: string[];

beforeEach(async () => {
  t = await createTestApp();
  ({ dir, db, app, shutdownReasons } = t);
});

afterEach(() => t.close());

describe('santé et sécurité', () => {
  it('GET /api/health renvoie l’identifiant de l’application', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health', headers: HOST });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ app: APP_ID, status: 'ok', port: PORT });
  });

  it('pose les en-têtes de sécurité (CSP stricte, nosniff, pas de cache API)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health', headers: HOST });
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('refuse un en-tête Host étranger (DNS rebinding)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { host: 'malveillant.example:5178' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('accepte localhost et refuse une origine externe', async () => {
    const ok = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { host: `localhost:${PORT}` },
    });
    expect(ok.statusCode).toBe(200);
    const bad = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: { ...HOST, origin: 'https://site-externe.example' },
      payload: { centreName: 'X' },
    });
    expect(bad.statusCode).toBe(403);
  });

  it('renvoie une erreur JSON en français pour une route inconnue', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/inexistant', headers: HOST });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toMatch(/introuvable/);
  });
});

describe('arrêt local', () => {
  it('refuse l’arrêt sans jeton', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/shutdown',
      headers: HOST,
      remoteAddress: '127.0.0.1',
    });
    expect(res.statusCode).toBe(403);
    expect(shutdownReasons).toHaveLength(0);
  });

  it('refuse l’arrêt avec un mauvais jeton', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/shutdown',
      headers: { ...HOST, [SHUTDOWN_TOKEN_HEADER]: 'mauvais' },
      remoteAddress: '127.0.0.1',
    });
    expect(res.statusCode).toBe(403);
  });

  it('accepte l’arrêt avec le jeton local', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/shutdown',
      headers: { ...HOST, [SHUTDOWN_TOKEN_HEADER]: 'jeton-de-test' },
      remoteAddress: '127.0.0.1',
    });
    expect(res.statusCode).toBe(202);
    expect(shutdownReasons).toHaveLength(1);
  });
});

describe('paramètres', () => {
  it('renvoie les valeurs par défaut puis enregistre une modification', async () => {
    const def = await app.inject({ method: 'GET', url: '/api/settings', headers: HOST });
    // Premier lancement : un centre « Mon centre » est créé (à renommer).
    expect(def.json()).toMatchObject({
      centreName: 'Mon centre',
      historyAutoAdd: true,
      historyRetentionYears: 5,
    });

    const put = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: HOST,
      payload: { centreName: 'Centre des Lilas' },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json().centreName).toBe('Centre des Lilas');

    const again = await app.inject({ method: 'GET', url: '/api/settings', headers: HOST });
    expect(again.json().centreName).toBe('Centre des Lilas');
  });

  it('refuse une valeur invalide avec un message lisible', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: HOST,
      payload: { historyRetentionYears: 0 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/invalides/);
  });
});

describe('base de données', () => {
  it('applique toutes les migrations', () => {
    expect(currentSchemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
    ).map((t) => t.name);
    for (const t of [
      'settings',
      'practitioners',
      'rule_overrides',
      'imports',
      'history_acts',
      'runs',
      'issue_status',
      'ccam_codes',
      'tariffs',
    ]) {
      expect(tables).toContain(t);
    }
  });

  it('sauvegarde la base avant une nouvelle migration', () => {
    const extra: Migration = {
      version: LATEST_SCHEMA_VERSION + 1,
      name: 'test',
      sql: 'CREATE TABLE t_test (x INTEGER)',
    };
    const backupsDir = join(dir, 'sauvegardes');
    const report = migrate(db, { backupsDir, migrations: [extra] });
    expect(report.applied).toEqual(['test']);
    expect(report.backupFile).not.toBeNull();
    expect(readdirSync(backupsDir).some((f) => f.startsWith('avant-migration-'))).toBe(true);
  });

  it('GET /api/about indique le dossier de données et les limites connues', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/about', headers: HOST });
    const body = res.json();
    expect(body.dataDir).toBe(dir);
    expect(body.schemaVersion).toBe(LATEST_SCHEMA_VERSION);
    expect(body.knownLimits.length).toBeGreaterThan(3);
  });
});
