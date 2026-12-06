import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { FIXTURES, guardPage, importWithCtrlO, shot } from './helpers.js';

/**
 * Écrans métier (phase 4) : suivi d'un point, exports, Vérifier un acte, Historique, Règles.
 * Les tests s'enchaînent dans l'ordre sur la même base temporaire.
 */
guardPage();
test.describe.configure({ mode: 'serial' });

test('contrôle réel : suivi d’un point conservé, export CSV', async ({ page }) => {
  await page.goto('/controle');
  await importWithCtrlO(page, join(FIXTURES, 'cas2.csv'));
  await expect(page.getByText('Export « cas2.csv »')).toBeVisible();

  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  const title = (await sheet.getByRole('heading').first().textContent()) ?? '';
  await sheet.getByRole('radio', { name: 'Justifié' }).click();
  await sheet.getByLabel('Commentaire').fill('Justificatif retrouvé au dossier');
  await sheet.getByRole('button', { name: 'Enregistrer le suivi' }).click();
  await expect(page.getByText('Suivi enregistré')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(page.getByText('Export « cas2.csv »')).toBeVisible();
  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  await expect(sheet.getByRole('heading').first()).toHaveText(title);
  await expect(sheet.getByRole('radio', { name: 'Justifié' })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByLabel('Commentaire')).toHaveValue('Justificatif retrouvé au dossier');
  await page.keyboard.press('Escape');

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).click();
  expect((await dl).suggestedFilename()).toMatch(/\.csv$/);
});

test('vérifier un acte avec l’historique du patient', async ({ page }) => {
  await page.goto('/verifier');
  await page.getByLabel('N° de dossier patient').fill('7001');
  await page.getByLabel('Acte (CCAM ou lettre NGAP)').fill('zcqm001');
  await expect(page.getByLabel('Acte (CCAM ou lettre NGAP)')).toHaveValue('ZCQM001');
  await page.getByLabel('Date prévue').fill('2026-12-06');
  await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
  await expect(page.getByText(/^(Autorisé|À vérifier avant de facturer|Non autorisé)$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /Historique utile du patient/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: '05/12/2026' }).first()).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, '20-verifier');
});

test('historique : statistiques, import en lot, sauvegarde, fiche patient', async ({ page }) => {
  await page.goto('/historique');
  // cas2.csv a été importé par deux tests précédents (une ligne par import).
  await expect(page.getByRole('cell', { name: 'cas2.csv', exact: true })).toHaveCount(2);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importer des exports passés' }).click();
  await (await chooser).setFiles([join(FIXTURES, 'hpast.csv'), join(FIXTURES, 'hpast2.csv')]);
  await expect(page.getByText(/2 exports importés/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('cell', { name: 'hpast2.csv', exact: true })).toBeVisible();

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger une sauvegarde' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^Historique patients .*\.json$/);

  await page.getByLabel('N° de dossier').fill('7001');
  await page.getByRole('button', { name: 'Ouvrir' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('Dossier 7001')).toBeVisible();
  await expect(sheet.getByText(/ZCQM001/).first()).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, '21-historique-fiche');
  await page.keyboard.press('Escape');
});

test('règles : gravité modifiée, conservée, puis valeurs par défaut', async ({ page }) => {
  await page.goto('/regles');
  await page.getByPlaceholder('Code, libellé, référence…').fill('S1');
  const select = page.getByLabel('Gravité de la règle S1', { exact: true });
  const initial = await select.inputValue();
  const next = initial === 'info' ? 'alerte' : 'info';
  await select.selectOption(next);
  await expect(page.getByText(`S1 : ${next === 'info' ? 'Info' : 'Alerte'}`)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Gravité de la règle S1', { exact: true })).toHaveValue(next);
  await shot(page, '22-regles');

  await page.getByRole('button', { name: 'Valeurs par défaut' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rétablir' }).click();
  await expect(page.getByText('Règles rétablies aux valeurs par défaut')).toBeVisible();
  await expect(page.getByLabel('Gravité de la règle S1', { exact: true })).toHaveValue(initial);
});

test('historique : vidage protégé par le mot VIDER', async ({ page }) => {
  await page.goto('/historique');
  await page.getByRole('button', { name: 'Vider l’historique' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Vider l’historique' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Tapez VIDER pour confirmer/).fill('vider');
  await confirm.click();
  await expect(page.getByText(/Historique vidé/)).toBeVisible();
  // Plus aucun acte : le bouton de vidage se désactive.
  await expect(page.getByRole('button', { name: 'Vider l’historique' })).toBeDisabled();
});
