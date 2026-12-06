import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Tests de bout en bout sur l'application CONSTRUITE (npm run build), comme en production.
// Le serveur tourne sur un port dédié avec un dossier de données temporaire (jamais %LOCALAPPDATA%).
const PORT = 5190;
const dataDir = process.env.CFS_E2E_DATA_DIR ?? mkdtempSync(join(tmpdir(), 'cfs-e2e-'));
process.env.CFS_E2E_DATA_DIR = dataDir;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'fr-FR',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `"${process.execPath}" --disable-warning=ExperimentalWarning app/server.mjs`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: { CFS_PORT: String(PORT), CFS_DATA_DIR: dataDir },
  },
});
