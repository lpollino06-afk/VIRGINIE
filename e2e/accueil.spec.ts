import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { FIXTURES, guardPage, shot } from './helpers.js';

/**
 * Accueil : suivi des deux extracts du jour (mi-journée, fin de journée) pour chaque centre.
 * Ce fichier passe en premier (ordre alphabétique) sur la base temporaire partagée.
 */
guardPage();
test.describe.configure({ mode: 'serial' });

const ALPHA = 'Centre Alpha (test)';
const BETA = 'Centre Bêta (test)';

test('ajout de deux centres depuis l’accueil', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/\d{4}$/);
  for (const name of [ALPHA, BETA]) {
    await page.getByRole('button', { name: 'Ajouter un centre' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ajouter un centre suivi' });
    await dialog.getByLabel('Nom du centre').fill(name);
    await dialog.getByRole('button', { name: 'Ajouter' }).click();
    await expect(page.getByRole('row', { name: new RegExp(name.replace(/[()]/g, '\\$&')) })).toBeVisible();
  }
  // Chaque centre suivi : deux extracts à faire.
  const beta = page.getByRole('row', { name: /Centre Bêta/ });
  await expect(beta.getByText('À faire')).toHaveCount(2);
});

test('import de l’extract de mi-journée d’un centre : fait, avec ses lignes bloquantes', async ({ page }) => {
  await page.goto('/');
  const alpha = page.getByRole('row', { name: /Centre Alpha/ });
  const chooser = page.waitForEvent('filechooser');
  await alpha.getByRole('button', { name: `Importer l’extract mi-journée de ${ALPHA}` }).click();
  await (await chooser).setFiles(join(FIXTURES, 'cas2.csv'));

  // L'interface bascule sur le centre et montre son contrôle.
  await expect(page).toHaveURL(/\/controle$/);
  await expect(page.getByText('Export « cas2.csv »')).toBeVisible();
  await expect(page.getByLabel('Centre affiché')).toHaveValue(/\d+/);
  await expect(page.getByLabel('Centre affiché').locator('option:checked')).toHaveText(ALPHA);

  await page
    .getByRole('complementary', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Accueil' })
    .click();
  const midi = alpha.getByRole('cell').nth(0);
  await expect(midi).toContainText(/Fait à \d{2}:\d{2}/);
  await expect(midi).toContainText(/lignes? bloquantes?|Aucune ligne bloquante/);
  await expect(alpha.getByRole('cell').nth(1)).toContainText('À faire');
  await expect(page.getByRole('row', { name: /Centre Bêta/ }).getByText('À faire')).toHaveCount(2);
  await page.waitForTimeout(600); // fin des animations d'entrée
  await shot(page, '00-accueil-suivi');
});

test('Ctrl+O : centre et extract choisis dans la fenêtre ; historique séparé par centre', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Importer l’export/ })).toBeVisible();
  await page.keyboard.press('Control+o');
  const dialog = page.getByRole('dialog', { name: 'Importer un extract' });
  await dialog.getByLabel('Centre').selectOption({ label: BETA });
  await dialog.getByRole('radio', { name: /^Fin de journée/ }).check();
  await page.waitForTimeout(300);
  await shot(page, '00-import-fenetre');
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
  await (await chooser).setFiles(join(FIXTURES, 'cas.csv'));
  await expect(page.getByText('Export « cas.csv »')).toBeVisible();

  await page.goto('/');
  const beta = page.getByRole('row', { name: /Centre Bêta/ });
  await expect(beta.getByRole('cell').nth(1)).toContainText(/Fait à/);
  await expect(beta.getByRole('cell').nth(0)).toContainText('À faire');

  // L'historique affiché est celui du centre courant (Bêta : seulement cas.csv).
  await page.goto('/historique');
  await expect(page.getByText(`Historique de ${BETA}`)).toBeVisible();
  await expect(page.getByRole('cell', { name: 'cas.csv', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'cas2.csv', exact: true })).toHaveCount(0);
});

test('suppression d’un centre : confirmation par son nom', async ({ page }) => {
  await page.goto('/parametres');
  const centres = page.locator('#centres');
  await centres.getByRole('button', { name: `Supprimer ${BETA}` }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Supprimer le centre' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox').fill(BETA);
  await confirm.click();
  await expect(page.getByText(`Centre « ${BETA} » supprimé`)).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('row', { name: /Centre Bêta/ })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Centre Alpha/ })).toBeVisible();
});
