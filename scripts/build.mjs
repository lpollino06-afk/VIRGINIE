// Construit l'application exécutable dans app/ :
//   app/web/        front compilé (Vite)
//   app/server.mjs  serveur (un seul fichier, sans node_modules)
//   app/launch.mjs  lanceur appelé par start.bat / stop.bat
//
// Usage : node scripts/build.mjs
import { build as esbuild } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'app');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

console.log(`\n▶ Construction de Contrôle facturation santé ${version}`);
rmSync(appDir, { recursive: true, force: true });
mkdirSync(appDir, { recursive: true });

// 1. Front (Vite). On appelle Vite avec le Node courant (fonctionne avec runtime\node.exe).
console.log('  • Front (Vite)…');
const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
execFileSync(process.execPath, [viteBin, 'build', '--logLevel', 'warn'], {
  cwd: join(root, 'apps', 'web'),
  stdio: 'inherit',
});
cpSync(join(root, 'apps', 'web', 'dist'), join(appDir, 'web'), { recursive: true });

// 2. Serveur et lanceur (esbuild) : un fichier ESM chacun, dépendances incluses.
console.log('  • Serveur et lanceur (esbuild)…');
await esbuild({
  entryPoints: {
    server: join(root, 'apps', 'server', 'src', 'index.ts'),
    launch: join(root, 'apps', 'server', 'src', 'launch.ts'),
  },
  outdir: appDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  minify: false, // lisible en cas de diagnostic sur le poste du centre
  sourcemap: false,
  legalComments: 'none',
  external: ['node:sqlite'],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Certaines dépendances CommonJS appellent require() : on le fournit dans le bundle ESM.
  banner: {
    js: "import { createRequire as __cfsCreateRequire } from 'node:module'; const require = __cfsCreateRequire(import.meta.url);",
  },
  logLevel: 'warning',
});

console.log(`✔ Application construite dans ${appDir}\n`);
