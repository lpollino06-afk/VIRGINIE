/**
 * Lanceur Windows, appelé par start.bat et stop.bat (compilé en `app/launch.mjs`).
 *
 *   node app/launch.mjs          → démarre le serveur si besoin, puis ouvre le navigateur
 *   node app/launch.mjs --stop   → arrête proprement le serveur
 *   node app/launch.mjs --raccourci → crée le raccourci sur le Bureau
 *
 * Le serveur est lancé en arrière-plan, détaché et SANS fenêtre console ; ses sorties vont
 * dans `logs/console.log`. Un second lancement ne crée pas de second serveur : il rouvre
 * seulement le navigateur sur l'instance existante.
 *
 * Les messages destinés à l'utilisateur sont en français (console de start.bat).
 * Variable de test : CFS_NO_BROWSER=1 n'ouvre pas le navigateur.
 */
import { spawn } from 'node:child_process';
import { existsSync, openSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHUTDOWN_TOKEN_HEADER } from '@cfs/shared';
import { resolveBasePort, resolvePaths } from './config.js';
import { findRunningInstance, probeHealth, readPortFile, readTextFile } from './services/instance.js';
import { createDesktopShortcut } from './services/windows.js';

const START_TIMEOUT_MS = 30_000;
const say = (msg: string): void => void process.stdout.write(`${msg}\n`);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function openBrowser(url: string): void {
  if (process.env.CFS_NO_BROWSER === '1') return;
  // Équivalent de « start "" http://… » : ouvre le navigateur par défaut.
  spawn('cmd.exe', ['/d', '/s', '/c', `start "" "${url}"`], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    windowsVerbatimArguments: true,
  }).unref();
}

async function start(): Promise<number> {
  const paths = resolvePaths();
  const basePort = resolveBasePort();

  const running = await findRunningInstance(basePort, paths.portFile);
  if (running) {
    const url = `http://127.0.0.1:${running.port}`;
    say(`Le logiciel est déjà lancé : ouverture de ${url}`);
    openBrowser(url);
    return 0;
  }

  const serverFile = join(dirname(fileURLToPath(import.meta.url)), 'server.mjs');
  if (!existsSync(serverFile)) {
    say(`Fichier introuvable : ${serverFile}`);
    say('L’application semble incomplète : décompressez à nouveau le fichier zip.');
    return 1;
  }

  rmSync(paths.portFile, { force: true }); // un ancien port.txt ne doit pas faire croire au démarrage
  const consoleLog = join(paths.logsDir, 'console.log');
  const out = openSync(consoleLog, 'a');
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', serverFile], {
    detached: true,
    windowsHide: true,
    stdio: ['ignore', out, out],
    env: process.env,
  });
  let exited: number | null = null;
  child.on('exit', (code) => (exited = code ?? 1));
  child.unref();

  say('Démarrage du serveur local, merci de patienter…');
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (exited !== null) break;
    const port = readPortFile(paths.portFile);
    if (port && (await probeHealth(port))) {
      const url = `http://127.0.0.1:${port}`;
      say(`Logiciel prêt : ${url}`);
      openBrowser(url);
      return 0;
    }
    await sleep(300);
  }

  say('');
  say('Le serveur n’a pas pu démarrer.');
  say(`Consultez le journal : ${consoleLog}`);
  say(`ainsi que les fichiers du dossier : ${paths.logsDir}`);
  return 1;
}

async function stop(): Promise<number> {
  const paths = resolvePaths();
  const port = readPortFile(paths.portFile);
  const token = readTextFile(paths.tokenFile);

  if (port && token && (await probeHealth(port))) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/shutdown`, {
        method: 'POST',
        headers: { [SHUTDOWN_TOKEN_HEADER]: token },
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // le serveur peut couper la connexion en s'arrêtant
    }
    for (let i = 0; i < 30; i++) {
      if (!(await probeHealth(port, 300))) {
        say('Logiciel arrêté.');
        return 0;
      }
      await sleep(300);
    }
  }

  // Secours : arrêt du processus dont le PID a été noté au démarrage.
  const pid = Number(readTextFile(paths.pidFile));
  if (Number.isInteger(pid) && pid > 0) {
    try {
      process.kill(pid);
      for (const f of [paths.portFile, paths.pidFile, paths.tokenFile]) rmSync(f, { force: true });
      say('Logiciel arrêté (arrêt forcé du processus).');
      return 0;
    } catch {
      // processus déjà terminé
    }
  }

  say('Le logiciel n’est pas lancé.');
  return 0;
}

/** Raccourci « Contrôle facturation santé » sur le Bureau (creer-raccourci.bat). */
async function shortcut(): Promise<number> {
  const lnk = createDesktopShortcut(dirname(fileURLToPath(import.meta.url)));
  say(`Raccourci créé sur le Bureau : ${lnk}`);
  return 0;
}

const action = process.argv.includes('--stop')
  ? stop
  : process.argv.includes('--raccourci')
    ? shortcut
    : start;
action().then(
  (code) => process.exit(code),
  (err: unknown) => {
    say(`Erreur inattendue : ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  },
);
