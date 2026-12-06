/**
 * Préférences d'affichage propres à ce navigateur (thème, barre latérale repliée…).
 * Le stockage peut être indisponible : on ne doit jamais planter pour autant.
 * Les données métier, elles, sont toujours en base sur le serveur.
 */
export function readPref(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // stockage indisponible : préférence non retenue
  }
}
