/**
 * Mise en forme française : montants « 1 234,56 € », dates « JJ/MM/AAAA », nombres groupés.
 * Toute valeur affichée passe par ici (le moteur et l'API ne formatent pas).
 */
const eurFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const intFmt = new Intl.NumberFormat('fr-FR');

export const formatEuros = (v: number): string => eurFmt.format(v);
export const formatInt = (v: number): string => intFmt.format(Math.round(v));
export const formatPercent = (v: number): string => `${intFmt.format(Math.round(v))} %`;

/** « 2026-12-04 » → « 04/12/2026 » (sans passer par Date : aucun décalage de fuseau). */
export function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Date et heure locales d'un horodatage ISO : « 04/12/2026 à 14:32 ». */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString('fr-FR');
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${date} à ${time}`;
}

/** Heure locale d'un horodatage ISO : « 14:32 ». */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Accord simple : pluriel(3, 'patient') → « 3 patients ». */
export const plural = (n: number, singular: string, pluralForm = `${singular}s`): string =>
  `${formatInt(n)} ${n > 1 ? pluralForm : singular}`;
