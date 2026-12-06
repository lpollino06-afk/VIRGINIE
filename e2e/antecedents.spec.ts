import { expect, test, type Page } from '@playwright/test';
import { guardPage, shot } from './helpers.js';

/**
 * Antécédents des patients : import du fichier (lignes ajoutées, doublons ignorés), colonnes
 * corrigées à la main, antécédents d'un patient. Données FICTIVES (dossiers 8801, 8802).
 */
guardPage();
test.describe.configure({ mode: 'serial' });

const csv = (lines: string[]) => ({
  name: 'antecedents.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(lines.join('\r\n'), 'utf8'),
});

async function importAntecedents(page: Page, file: ReturnType<typeof csv>) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importer un fichier d’antécédents' }).click();
  await (await chooser).setFiles(file);
}

test('import des antécédents puis mise à jour : les doublons sont ignorés', async ({ page }) => {
  await page.goto('/antecedents');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Antécédents des patients');
  const lines = [
    'N° dossier patient;Date;Catégorie;Antécédent;Dents',
    '8801;10/03/2026;Dentaire;Extraction;36',
    '8801;01/02/2026;Médical;ALD diabète;',
  ];
  await importAntecedents(page, csv(lines));
  await expect(page.getByText('2 antécédents ajoutés')).toBeVisible();

  await importAntecedents(page, csv([...lines, '8802;01/12/2026;Médical;Grossesse;']));
  await expect(page.getByText(/1 antécédent ajouté, 2 déjà connus/)).toBeVisible();
  const files = page.getByRole('table', { name: 'Fichiers d’antécédents importés' });
  await expect(files.getByRole('row')).toHaveCount(3); // en-tête + 2 imports

  await page.getByLabel('N° de dossier').fill('8801');
  await page.getByRole('button', { name: 'Afficher' }).click();
  await expect(page.getByText('Dentaire : Extraction')).toBeVisible();
  await expect(page.getByText(/10\/03\/2026 · dent 36/)).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, '23-antecedents');
});

test('colonnes non reconnues : choisies à la main, le fichier est relu', async ({ page }) => {
  await page.goto('/antecedents');
  await importAntecedents(page, csv(['Num;Quand;Texte', '8803;05/06/2026;Allergie pénicilline']));
  await expect(page.getByText('Colonnes à compléter')).toBeVisible();
  await page.getByLabel('Colonne pour « N° dossier patient »').selectOption('Num');
  await expect(page.getByLabel('Colonne pour « N° dossier patient »')).toHaveValue('Num');
  await page.getByLabel('Colonne pour « Libellé / description »').selectOption('Texte');
  await expect(page.getByText('1 antécédent ajouté')).toBeVisible();
  // Retour à l'automatique pour les fichiers suivants (profil commun).
  await page.getByLabel('Colonne pour « N° dossier patient »').selectOption('__auto');
  await page.getByLabel('Colonne pour « Libellé / description »').selectOption('__auto');
  await expect(page.getByLabel('Colonne pour « Libellé / description »')).toHaveValue('__auto');
});
