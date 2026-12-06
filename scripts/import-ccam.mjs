// Convertit le fichier CCAM d'ameli (xls) en data-seed/ccam-vXX.json (format du legacy).
//
// Usage : node scripts/import-ccam.mjs [fichier.xls] [--verifier]
//   par défaut : docs/sources/ccam-v84.xls
//   --verifier : compare le résultat à legacy/ccam.json (doit être identique pour la v84)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--')) ?? join(root, 'docs', 'sources', 'ccam-v84.xls');
const verify = args.includes('--verifier');

const { readLargestSheetGrid } = await tsImport(
  '../apps/server/src/services/import/xlsx.ts',
  import.meta.url,
);
const { convertCcamGrid } = await tsImport(
  '../apps/server/src/services/referentiels/ccamXls.ts',
  import.meta.url,
);

const types = JSON.parse(readFileSync(join(root, 'data-seed', 'ccam-types-actes.json'), 'utf8'));
const grid = readLargestSheetGrid(readFileSync(file));
const { data, inferredTypes } = convertCcamGrid(grid, types, `${basename(file)} (CNAM)`);
if (!data.v) throw new Error('Version de la CCAM introuvable dans le titre du fichier.');

const out = join(root, 'data-seed', `ccam-v${data.v}.json`);
writeFileSync(out, JSON.stringify(data) + '\n', 'utf8');
console.log(`✔ ${out}`);
console.log(
  `  CCAM v${data.v} applicable au ${data.date} : ${Object.keys(data.codes).length} codes, ${inferredTypes} types d'actes déduits de la rubrique`,
);

if (verify) {
  const legacy = JSON.parse(readFileSync(join(root, 'legacy', 'ccam.json'), 'utf8'));
  const a = legacy.codes;
  const b = data.codes;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let diff = 0;
  for (const k of keys) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) {
      if (diff < 5)
        console.log(
          `  ≠ ${k}\n    legacy : ${JSON.stringify(a[k])?.slice(0, 200)}\n    nouveau: ${JSON.stringify(b[k])?.slice(0, 200)}`,
        );
      diff++;
    }
  }
  console.log(
    diff
      ? `✘ ${diff} codes différents de legacy/ccam.json`
      : '✔ Identique à legacy/ccam.json (tous les codes, tous les champs)',
  );
  process.exitCode = diff ? 1 : 0;
}
