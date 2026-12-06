import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { FIXTURES, guardPage, importWithCtrlO, shot } from './helpers.js';

/**
 * Import réel d'un export par l'interface (le contrôle est lancé aussitôt), correspondance des
 * colonnes, nomenclatures.
 */
guardPage();

test('import d’un export par Ctrl+O : contrôle immédiat, puis données importées', async ({ page }) => {
  await page.goto('/controle');
  await importWithCtrlO(page, join(FIXTURES, 'cas2.csv'));

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /lignes? à corriger avant télétransmission/,
  );
  await expect(page.getByText('Export « cas2.csv »')).toBeVisible();
  await page.waitForTimeout(1000);
  await shot(page, '10-import-controle');

  await page
    .getByRole('complementary', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Données importées' })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('cas2.csv');
  await expect(page.getByText(/UTF-8, séparateur point-virgule/)).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: /^14$/ })).toBeVisible(); // 14 patients
  await expect(page.getByRole('tab', { name: /Correspondance des colonnes/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(
    page.getByLabel('Colonne pour « Spécialité (OMNI, ODF, CO, MBD, MG, PED, PSY, CARDIO…) »'),
  ).toHaveValue('__auto');
  await shot(page, '11-donnees-colonnes');

  await page.getByRole('tab', { name: /Lignes importées/ }).click();
  const table = page.getByRole('table', { name: 'Lignes importées' });
  await expect(table.getByText('ZCQM001').first()).toBeVisible();
  await page.getByPlaceholder('Filtrer : patient, code, facture…').fill('AMK');
  await expect(page.getByText('2 lignes sur 23')).toBeVisible();
  await shot(page, '12-donnees-lignes');
});

test('correction manuelle d’une colonne, puis retour à l’automatique', async ({ page }) => {
  await page.goto('/controle');
  await importWithCtrlO(page, join(FIXTURES, 'cas.csv'));
  await expect(page.getByText('Export « cas.csv »')).toBeVisible();
  await page.goto('/donnees');
  const select = page.getByLabel('Colonne pour « Base de remboursement »');
  await expect(select).toHaveValue('__auto');
  await select.selectOption('__none');
  await expect(page.getByText('Correspondance enregistrée')).toBeVisible();
  await expect(select).toHaveValue('__none');

  await page.getByRole('button', { name: /Rétablir la reconnaissance automatique/ }).click();
  await expect(select).toHaveValue('__auto');
});

test('un fichier sans colonne indispensable : contrôle signalé incomplet, jamais « conforme »', async ({
  page,
}) => {
  await page.goto('/controle');
  await importWithCtrlO(page, {
    name: 'incomplet.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date Acte;N° dossier patient;Code Acte\r\n04/12/2026;1042;C\r\n'),
  });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Export importé : colonnes à compléter');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Colonne « Praticien » introuvable dans le fichier' }),
  ).toBeVisible();
  await expect(page.getByText('Contrôle incomplet')).toBeVisible();
});

test('un fichier d’un autre format est refusé avec un message en français', async ({ page }) => {
  await page.goto('/controle');
  await importWithCtrlO(page, {
    name: 'rapport.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7'),
  });
  await expect(page.getByText('Import impossible')).toBeVisible();
  await expect(page.getByText(/n’est pas un export CSV ou Excel/)).toBeVisible();
});

test('nomenclatures : recherche CCAM, tarifs NGAP datés, plafonds HLF', async ({ page }) => {
  await page.goto('/nomenclatures');
  const refs = page.getByRole('region', { name: 'Référentiels chargés' });
  await expect(refs.getByText('v84')).toBeVisible();
  await expect(refs.getByText(/8\s261 codes/)).toBeVisible();

  await page.getByPlaceholder(/Code ou mots du libellé/).fill('HBJD001');
  const row = page.getByRole('row', { name: /HBJD001/ });
  await expect(row).toContainText('28,92');
  await row.click();
  await expect(page.getByText(/deux actes au plus peuvent être facturés/)).toBeVisible();
  await shot(page, '13-nomenclatures-ccam');

  await page.getByRole('tab', { name: 'Tarifs NGAP' }).click();
  await page.getByLabel('Lettre clé').fill('G');
  await page.getByLabel('Date d’effet').fill('2026-12-01');
  await page.getByLabel('Valeur (€)').fill('31,50');
  await page.getByLabel('Source (texte officiel)').fill('Test de bout en bout');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByText('Tarif enregistré')).toBeVisible();
  const gRow = page.getByRole('row', { name: /^G\s/ });
  await expect(gRow).toContainText('31,50');
  await shot(page, '14-nomenclatures-tarifs');
  await gRow.getByRole('button', { name: /Supprimer la valeur saisie du 01\/12\/2026/ }).click();
  await expect(gRow).toContainText('30,00');

  await page.getByRole('tab', { name: 'Plafonds HLF' }).click();
  await expect(page.getByText(/127 plafonds/)).toBeVisible();
});
