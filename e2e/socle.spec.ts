import { expect, test } from '@playwright/test';
import { guardPage, runDemo, shot } from './helpers.js';

/**
 * Socle : navigation, exemple de contrôle, clavier, thème, paramètres.
 */
guardPage();

test('chaque écran s’affiche, en français, sans page blanche', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Serveur local actif')).toBeVisible();
  await shot(page, '01-accueil');

  const screens: [string, string | RegExp][] = [
    ['Contrôle du jour', /.+/],
    ['Vérifier un acte', 'Vérifier un acte'],
    ['Données importées', /Données importées|\.csv$/],
    ['Nomenclatures', 'Nomenclatures'],
    ['Historique patients', 'Historique des patients'],
    ['Antécédents', 'Antécédents des patients'],
    ['Règles', 'Règles de contrôle'],
    ['Paramètres', 'Paramètres'],
    ['À propos', 'À propos'],
    ['Accueil', /\d{4}$/], // la date du jour
  ];
  const nav = page.getByRole('complementary', { name: 'Navigation principale' });
  for (const [link, heading] of screens) {
    await nav.getByRole('link', { name: link, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
  await shot(page, '02-a-propos');
});

test('exemple de contrôle : filtres, détail au clavier', async ({ page }) => {
  await runDemo(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('à corriger avant télétransmission');
  await page.waitForTimeout(1200); // fin des animations des compteurs
  await shot(page, '03-controle-resultat');

  // Filtre par gravité : seulement les alertes.
  const sev = page.getByRole('group', { name: 'Filtrer par gravité' });
  await sev.getByRole('button', { name: /Alerte/ }).click();
  await expect(sev.getByRole('button', { name: /Alerte/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('region', { name: 'Points du contrôle' }).getByText('Alerte').first(),
  ).toBeVisible();
  await sev.getByRole('button', { name: 'Toutes gravités' }).click();

  // J sélectionne le premier point, Entrée ouvre le détail, J passe au suivant, Échap ferme.
  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Ligne d’origine')).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, '04-detail-point');
  const firstTitle = await sheet.getByRole('heading').first().textContent();
  await page.keyboard.press('j');
  await expect(sheet.getByRole('heading').first()).not.toHaveText(firstTitle ?? '');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test('thème sombre', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Thème d’affichage' }).click();
  await page.getByRole('menuitem', { name: 'Sombre' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await runDemo(page);
  await page.waitForTimeout(1200);
  await shot(page, '05-controle-sombre');
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/); // préférence conservée
});

test('paramètres : réglages enregistrés en base, centre renommé', async ({ page }) => {
  await page.goto('/parametres');
  await page.getByLabel('Délai de facturation (jours ouvrés)').fill('10');
  await page.getByLabel('Arrêt automatique après inactivité (heures, 0 = jamais)').fill('6');
  const bar = page.getByRole('status').filter({ hasText: 'réglage(s) modifié(s)' });
  await expect(bar).toContainText('2 réglage(s)');
  await bar.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Paramètres enregistrés')).toBeVisible();
  await expect(bar).toBeHidden();

  const centres = page.locator('#centres');
  const first = (await centres.getByRole('listitem').first().locator('span').first().textContent()) ?? '';
  await centres.getByRole('button', { name: `Renommer ${first}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Renommer le centre' });
  await dialog.getByLabel('Nom du centre').fill('Centre de santé des Lilas');
  await dialog.getByRole('button', { name: 'Renommer' }).click();
  await expect(page.getByText('Centre renommé')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Délai de facturation (jours ouvrés)')).toHaveValue('10');
  await expect(page.locator('#centres').getByText('Centre de santé des Lilas')).toBeVisible();
  await shot(page, '06-parametres');
});

test('Ctrl+O demande l’extract puis le fichier ; / place le curseur dans la recherche', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Importer l’export/ })).toBeVisible();
  await page.keyboard.press('Control+o');
  const dialog = page.getByRole('dialog', { name: 'Importer un extract' });
  await expect(dialog.getByRole('radio', { name: /^Fin de journée/ })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
  await chooser;
  await page.keyboard.press('/');
  await expect(page.getByPlaceholder('Rechercher un patient, une facture, un code…')).toBeFocused();
});
