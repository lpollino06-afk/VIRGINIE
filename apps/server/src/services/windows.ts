/**
 * Intégration Windows SANS droits administrateur : ouverture d'un dossier dans l'Explorateur,
 * raccourci sur le Bureau, démarrage avec la session (dossier « Démarrage » de l'utilisateur).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const SHORTCUT_NAME = 'Contrôle facturation santé.lnk';

/** Dossier du logiciel (celui qui contient start.bat). */
export function installRoot(appRoot: string): string | null {
  for (const dir of [resolve(appRoot, '..'), resolve(appRoot, '..', '..', '..')]) {
    if (existsSync(join(dir, 'start.bat'))) return dir;
  }
  return null;
}

export function openFolder(path: string): void {
  if (process.platform !== 'win32') return;
  spawn('explorer.exe', [path], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
}

const psQuote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

function createShortcut(lnk: string, root: string): void {
  const icon = [join(root, 'app', 'web', 'icone.ico'), join(root, 'apps', 'web', 'public', 'icone.ico')].find(
    (p) => existsSync(p),
  );
  const script = [
    '$s = (New-Object -ComObject WScript.Shell).CreateShortcut(' + psQuote(lnk) + ')',
    '$s.TargetPath = ' + psQuote(join(root, 'start.bat')),
    '$s.WorkingDirectory = ' + psQuote(root),
    '$s.WindowStyle = 7',
    '$s.Description = ' + psQuote('Contrôle facturation santé'),
    icon ? '$s.IconLocation = ' + psQuote(icon) : '',
    '$s.Save()',
  ]
    .filter(Boolean)
    .join('; ');
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    {
      windowsHide: true,
      encoding: 'utf8',
    },
  );
  if (r.status !== 0)
    throw new Error(`Création du raccourci impossible${r.stderr ? ' : ' + r.stderr.trim() : ''}`);
}

const desktopDir = (): string => join(homedir(), 'Desktop');
const startupDir = (): string =>
  join(
    process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'),
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Startup',
  );

export function createDesktopShortcut(appRoot: string): string {
  const root = installRoot(appRoot);
  if (!root) throw new Error('Dossier du logiciel introuvable (start.bat).');
  const lnk = join(desktopDir(), SHORTCUT_NAME);
  createShortcut(lnk, root);
  return lnk;
}

/** Active ou désactive le lancement du logiciel à l'ouverture de la session Windows. */
export function setStartWithWindows(appRoot: string, enabled: boolean): void {
  if (process.platform !== 'win32') return;
  const lnk = join(startupDir(), SHORTCUT_NAME);
  if (!enabled) {
    rmSync(lnk, { force: true });
    return;
  }
  const root = installRoot(appRoot);
  if (!root) throw new Error('Dossier du logiciel introuvable (start.bat).');
  createShortcut(lnk, root);
}
