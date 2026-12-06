import { defineConfig } from 'vitest/config';

// Tests unitaires de tous les paquets (moteur, partagé, serveur).
// Les tests de bout en bout (Playwright) sont lancés séparément par `npm run e2e`.
//
// Deux projets : les tests unitaires (en parallèle), puis les tests de performance, lancés APRÈS
// et un fichier à la fois (groupOrder), pour mesurer des durées sans concurrence.
const UNIT = ['packages/*/test/**/*.test.ts', 'apps/server/test/**/*.test.ts'];
const PERF = ['packages/engine/test/perf.test.ts', 'apps/server/test/perf.test.ts'];

export default defineConfig({
  test: {
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/engine/src/**'],
    },
    projects: [
      { test: { name: 'unitaires', include: UNIT, exclude: PERF, sequence: { groupOrder: 0 } } },
      {
        test: {
          name: 'performance',
          include: PERF,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
