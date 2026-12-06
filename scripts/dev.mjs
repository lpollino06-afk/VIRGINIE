// Mode développement : serveur (rechargé à chaque modification) + front Vite.
//   Serveur : http://127.0.0.1:5178   (données dans .data/ du dépôt, jamais dans %LOCALAPPDATA%)
//   Front   : http://127.0.0.1:5173   (relaie /api vers le serveur)
//
// Usage : npm run dev   (Ctrl+C pour tout arrêter)
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, CFS_DEV: '1', CFS_DATA_DIR: process.env.CFS_DATA_DIR || join(root, '.data') };

const run = (name, args, cwd) => {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
  child.on('exit', (code) => {
    console.log(`[${name}] arrêté (code ${code})`);
    process.exit(code ?? 0);
  });
  return child;
};

const children = [
  run(
    'serveur',
    [join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'watch', '--clear-screen=false', 'src/index.ts'],
    join(root, 'apps', 'server'),
  ),
  run('front', [join(root, 'node_modules', 'vite', 'bin', 'vite.js')], join(root, 'apps', 'web')),
];

process.on('SIGINT', () => {
  for (const c of children) c.kill();
  process.exit(0);
});
