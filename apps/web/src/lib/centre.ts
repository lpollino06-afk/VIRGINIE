/**
 * Centre courant de l'interface. Chaque requête vers le serveur le désigne (en-tête x-cfs-centre,
 * ou paramètre ?centre= pour les téléchargements) : historique, contrôle, réglages et règles
 * sont propres à chaque centre.
 */
import { CENTRE_HEADER } from '@cfs/shared';
import { readPref, writePref } from './storage';

const KEY = 'cfs-centre';

function parse(s: string): number | null {
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? n : null;
}

let current: number | null = parse(readPref(KEY, ''));

export const getCentreId = (): number | null => current;

export function setCentreId(id: number): void {
  current = id;
  writePref(KEY, String(id));
}

export function centreHeaders(): Record<string, string> {
  return current ? { [CENTRE_HEADER]: String(current) } : {};
}

/** Ajoute le centre courant à une adresse (liens de téléchargement). */
export function withCentre(url: string): string {
  if (!current) return url;
  return `${url}${url.includes('?') ? '&' : '?'}centre=${current}`;
}
