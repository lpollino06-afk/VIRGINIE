import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Outils communs aux tests de bout en bout.
 * Toute requête qui sort de 127.0.0.1 est BLOQUÉE et fait échouer le test (aucun appel Internet) ;
 * toute erreur dans la console du navigateur aussi. CFS_SHOTS=<dossier> enregistre des captures.
 */
export const FIXTURES = resolve(import.meta.dirname, '..', 'fixtures');

const shotsDir = process.env.CFS_SHOTS;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
export const shot = async (page: Page, name: string): Promise<void> => {
  if (shotsDir) await page.screenshot({ path: join(shotsDir, `${name}.png`) });
};

/** Garde-fous : aucune requête externe, aucune erreur de console (sauf erreurs HTTP 4xx attendues). */
export function guardPage(): void {
  let external: string[] = [];
  let consoleErrors: string[] = [];
  test.beforeEach(async ({ page }) => {
    external = [];
    consoleErrors = [];
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      external.push(url.href);
      return route.abort();
    });
    page.on('console', (m) => {
      if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => consoleErrors.push(e.message));
  });
  test.afterEach(() => {
    expect(external, 'aucune requête hors de 127.0.0.1').toEqual([]);
    expect(consoleErrors, 'aucune erreur dans la console').toEqual([]);
  });
}

/**
 * Importe un fichier par Ctrl+O, comme l'utilisateur : la fenêtre demande l'extract
 * (par défaut « Hors suivi », pour ne pas toucher au suivi de l'accueil), puis le fichier.
 */
export async function importWithCtrlO(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
  slot: 'Mi-journée' | 'Fin de journée' | 'Hors suivi' = 'Hors suivi',
): Promise<void> {
  // Raccourci actif une fois le cadre affiché (après lecture de la liste des centres).
  await expect(page.getByRole('button', { name: /Importer l’export/ })).toBeVisible();
  await page.keyboard.press('Control+o');
  const dialog = page.getByRole('dialog', { name: 'Importer un extract' });
  await dialog.getByRole('radio', { name: new RegExp(`^${slot}`) }).check();
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
  await (await chooser).setFiles(file);
}

/** Lance l'exemple fictif, qu'un contrôle soit déjà affiché ou non. */
export async function runDemo(page: Page): Promise<void> {
  await page.goto('/controle');
  const banner = page.getByText('Exemple fictif : patients, actes et historique inventés');
  const button = page.getByRole('button', { name: /Charger un exemple|Voir l’exemple de contrôle/ });
  // L'exemple est peut-être déjà affiché (test précédent) : son bouton est alors masqué.
  await expect(banner.or(button).first()).toBeVisible();
  if (!(await banner.isVisible())) await button.click();
  await expect(banner).toBeVisible({ timeout: 10_000 });
}
