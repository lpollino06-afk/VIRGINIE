/**
 * Instance unique et fichiers techniques du serveur (port.txt, serveur.pid, jeton.txt).
 * Utilisé à la fois par le serveur et par le lanceur (`launch.ts`).
 */
import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { APP_ID, PORT_FALLBACK_COUNT, healthSchema, type Health } from '@cfs/shared';

/** Interroge `/api/health` sur un port ; renvoie la réponse si c'est bien CETTE application. */
export async function probeHealth(port: number, timeoutMs = 800): Promise<Health | null> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const parsed = healthSchema.safeParse(await res.json());
    return parsed.success && parsed.data.app === APP_ID ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Ports essayés : celui de port.txt d'abord (dernier utilisé), puis base … base+10. */
export function candidatePorts(basePort: number, lastPort: number | null): number[] {
  const range = Array.from({ length: PORT_FALLBACK_COUNT + 1 }, (_, i) => basePort + i);
  return lastPort ? [lastPort, ...range.filter((p) => p !== lastPort)] : range;
}

/** Cherche une instance déjà lancée de l'application. */
export async function findRunningInstance(basePort: number, portFile: string): Promise<Health | null> {
  for (const port of candidatePorts(basePort, readPortFile(portFile))) {
    const h = await probeHealth(port);
    if (h) return h;
  }
  return null;
}

export function readPortFile(portFile: string): number | null {
  try {
    const p = Number(readFileSync(portFile, 'utf8').trim());
    return Number.isInteger(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

export function readTextFile(file: string): string | null {
  try {
    return readFileSync(file, 'utf8').trim();
  } catch {
    return null;
  }
}

/** Nouveau jeton aléatoire pour l'arrêt local. */
export const newToken = (): string => randomBytes(32).toString('hex');

export function writeInstanceFiles(
  f: { portFile: string; pidFile: string; tokenFile: string },
  port: number,
  token: string,
): void {
  writeFileSync(f.tokenFile, token, 'utf8');
  writeFileSync(f.pidFile, String(process.pid), 'utf8');
  writeFileSync(f.portFile, String(port), 'utf8'); // écrit en dernier : signale « prêt » au lanceur
}

export function removeInstanceFiles(f: { portFile: string; pidFile: string; tokenFile: string }): void {
  for (const file of [f.portFile, f.pidFile, f.tokenFile]) rmSync(file, { force: true });
}
