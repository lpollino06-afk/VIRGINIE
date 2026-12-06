// Construit le zip distribuable : dist/ControleFacturation-<version>.zip
//
//   1. build de l'application (front + serveur) → app/
//   2. téléchargement de Node.js officiel win-x64 (nodejs.org/dist), vérification SHA-256,
//      extraction de node.exe SEUL dans runtime/
//   3. copie de start.bat, stop.bat, creer-raccourci.bat, LISEZ-MOI.txt, app/, data-seed/
//   4. compression en zip (outil tar intégré à Windows 10/11)
//
// Usage : npm run release
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Version de Node.js embarquée (LTS « Krypton »). Changer ici suffit pour monter de version. */
const NODE_VERSION = 'v24.23.0';
const NODE_DIST = `node-${NODE_VERSION}-win-x64`;
const SIZE_TARGET_MB = 60;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const releaseName = `ControleFacturation-${version}`;
const distDir = join(root, 'dist');
const outDir = join(distDir, releaseName);
const zipFile = join(distDir, `${releaseName}.zip`);
const cacheDir = join(root, '.cache');

const step = (msg) => console.log(`\n▶ ${msg}`);
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status}) : ${url}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

// 1. Application
step('Construction de l’application');
execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'inherit' });

// 2. Node.js portable, vérifié
step(`Node.js ${NODE_VERSION} (win-x64)`);
mkdirSync(cacheDir, { recursive: true });
const nodeZip = join(cacheDir, `${NODE_DIST}.zip`);
const sums = await (await fetch(`https://nodejs.org/dist/${NODE_VERSION}/SHASUMS256.txt`)).text();
const expected = sums
  .split('\n')
  .find((l) => l.trim().endsWith(`${NODE_DIST}.zip`))
  ?.split(/\s+/)[0];
if (!expected) throw new Error('Somme SHA-256 introuvable dans SHASUMS256.txt');
if (!existsSync(nodeZip) || sha256(nodeZip) !== expected) {
  console.log('  • téléchargement depuis nodejs.org…');
  await download(`https://nodejs.org/dist/${NODE_VERSION}/${NODE_DIST}.zip`, nodeZip);
}
const actual = sha256(nodeZip);
if (actual !== expected) throw new Error(`SHA-256 invalide pour ${NODE_DIST}.zip : ${actual} ≠ ${expected}`);
console.log(`  • SHA-256 vérifiée : ${actual}`);

// 3. Assemblage du dossier
step(`Assemblage de ${releaseName}`);
rmSync(outDir, { recursive: true, force: true });
rmSync(zipFile, { force: true });
mkdirSync(join(outDir, 'runtime'), { recursive: true });
execFileSync('tar', ['-xf', nodeZip, '-C', cacheDir, `${NODE_DIST}/node.exe`]);
cpSync(join(cacheDir, NODE_DIST, 'node.exe'), join(outDir, 'runtime', 'node.exe'));
cpSync(join(root, 'app'), join(outDir, 'app'), { recursive: true });
for (const f of ['start.bat', 'stop.bat', 'creer-raccourci.bat', 'LISEZ-MOI.txt'])
  cpSync(join(root, f), join(outDir, f));
if (existsSync(join(root, 'data-seed')))
  cpSync(join(root, 'data-seed'), join(outDir, 'data-seed'), { recursive: true });

// 4. Zip
step('Compression');
execFileSync('tar', ['-a', '-cf', zipFile, '-C', distDir, releaseName]);
const mb = statSync(zipFile).size / 1024 / 1024;
console.log(`\n✔ ${zipFile}`);
console.log(
  `  Taille : ${mb.toFixed(1)} Mo (cible < ${SIZE_TARGET_MB} Mo)${mb > SIZE_TARGET_MB ? '  ⚠ AU-DESSUS DE LA CIBLE' : ''}\n`,
);
