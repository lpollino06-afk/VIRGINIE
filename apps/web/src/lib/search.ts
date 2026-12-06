/** Texte de recherche normalisé : sans accents, en minuscules, espaces réduits. */
export const normalizeSearch = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
