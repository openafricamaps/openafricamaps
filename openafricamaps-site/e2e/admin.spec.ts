import { expect, test, type Page } from '@playwright/test';
import { open, shot } from './helpers';

/** Changes data: only runs when a test service gives its code. */
const CODE = process.env.E2E_ADMIN_CODE ?? '';
test.skip(!CODE, "E2E_ADMIN_CODE est vide : les essais d'administration sont passés.");
// One after the other: a key created here would close the service to the other tests.
test.describe.configure({ mode: 'serial' });

async function enter(page: Page, tab: string): Promise<string[]> {
  const errors = await open(page, `/admin/${tab}`);
  await page.getByLabel("Code d'administration").fill(CODE);
  await page.getByRole('button', { name: 'Entrer' }).click();
  await expect(page.getByRole('group', { name: "Partie de l'administration" })).toBeVisible();
  return errors;
}

test('un mauvais code est refusé', async ({ page }) => {
  await open(page, '/admin');
  await page.getByLabel("Code d'administration").fill('mauvais');
  await page.getByRole('button', { name: 'Entrer' }).click();
  await expect(page.getByText("Ce code d'administration n'est pas le bon.")).toBeVisible();
});

test('résumé', async ({ page }) => {
  const errors = await enter(page, 'resume');
  await expect(page.getByText('Pays prêts')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Demandes reçues avec une clé' })).toBeVisible();
  await shot(page, 'admin-resume');
  expect(errors).toEqual([]);
});

test('mes lieux : saisir, chercher, modifier, importer, supprimer', async ({ page }) => {
  const errors = await enter(page, 'lieux');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByLabel('Nom', { exact: true }).fill('Dépôt Essai Web');
  await page.getByLabel('Horaires').fill('Mo-Sa 08:00-20:00');
  await page.getByLabel('Groupe').fill('Dépôts');
  await page.getByRole('radio', { name: 'Bleu' }).check();
  await page.getByRole('radio', { name: 'Dépôt', exact: true }).check();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Dépôt Essai Web')).toBeVisible();
  await shot(page, 'admin-lieux');
  await page.locator('.found', { hasText: 'Dépôt Essai Web' }).click();
  await expect(page.getByRole('radio', { name: 'Bleu' })).toBeChecked();
  await expect(page.getByLabel('Groupe')).toHaveValue('Dépôts');
  await page.getByLabel('Nom', { exact: true }).fill('Dépôt Essai Deux');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Dépôt Essai Deux')).toBeVisible();
  const csv = 'nom;latitude;longitude;categorie;telephone\nRelais Essai CSV;12,6401;-8,0031;boutique-kiosque;+223 70 00 00 00\nLigne fausse;;;;\n';
  await page.getByRole('button', { name: 'Ajouter une liste ou un fichier' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'l.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Enregistrer 1 lieu' }).click();
  await expect(page.getByText('1 lieu enregistré, 1 ligne ignorée')).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter une liste ou un fichier' }).click();
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await shot(page, 'admin-liste');
  await page.getByRole('button', { name: 'Enregistrer 3 lieux' }).click();
  await expect(page.getByText('3 lieux enregistrés')).toBeVisible();
  await page.getByLabel('Filtrer par nom').fill('garage');
  await expect(page.locator('.found')).toHaveCount(1);
  await page.getByLabel('Filtrer par nom').fill('');
  await page.getByLabel('Catégorie').selectOption('garage-reparation');
  await expect(page.locator('.found')).toHaveCount(1);
  await page.getByLabel('Catégorie').selectOption('');
  for (const name of ['Dépôt Essai Deux', 'Relais Essai CSV', 'Exemple : boutique Bolibana', 'Exemple : point relais Hamdallaye', 'Exemple : garage Missira']) {
    await page.getByRole('button', { name: `Supprimer ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
    await expect(page.locator('.found', { hasText: name })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('pays : ajouter, activer, planifier, importer puis annuler', async ({ page }) => {
  const errors = await enter(page, 'pays');
  await page.getByLabel('Chercher un pays').fill('Gambie');
  const row = page.locator('.found', { hasText: 'Gambie' });
  await expect(row).toBeVisible();
  await row.click();
  if (await page.getByText('Le pays est créé vide', { exact: false }).isVisible()) {
    await page.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  }
  await expect(page.getByLabel('Mise à jour automatique')).toBeVisible();
  await page.getByLabel('Mise à jour automatique').selectOption('monthly');
  await expect(page.getByText('Mise à jour réglée')).toBeVisible();
  await expect(page.getByLabel('Mise à jour automatique')).toHaveValue('monthly');
  await shot(page, 'admin-pays');
  const visible = page.getByLabel('Visible dans le service');
  if (!(await visible.isChecked())) await visible.click();
  await expect(visible).toBeChecked();
  await visible.click();
  await page.getByRole('button', { name: 'Désactiver' }).click();
  await expect(visible).not.toBeChecked();
  await visible.click();
  await expect(visible).toBeChecked();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  for (const name of ['Limites seulement', 'Importer']) {
    await page.goto('/fr/carte#/admin/travaux');
    await page.getByRole('button', { name: 'Pays', exact: true }).click();
    await page.getByLabel('Chercher un pays').fill('Gambie');
    await row.click();
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('button', { name: "Lancer l'import" }).click();
    await expect(page).toHaveURL(/admin\/travaux/);
    await page.locator('.found', { hasText: 'En attente' }).first().click();
    await page.getByRole('button', { name: 'Annuler ce travail' }).click();
    await expect(page.getByRole('dialog').getByText('Annulé', { exact: true })).toBeVisible();
    await shot(page, 'admin-travaux');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  }
  expect(errors).toEqual([]);
});

test('travaux : routes et carte mises en attente, puis annulées', async ({ page }) => {
  const errors = await enter(page, 'travaux');
  await page.getByLabel('Type de travail').selectOption('BUILD_TILES');
  await page.getByLabel('État').selectOption('COMPLETED');
  await expect(page.locator('.found').first()).toContainText('Fond de carte');
  await page.getByLabel('Type de travail').selectOption('');
  await page.getByLabel('État').selectOption('');
  for (const name of ['Recalculer les routes', 'Refaire la carte']) {
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Lancer' }).click();
    await expect(page.getByText('Travail mis en attente')).toBeVisible();
    await page.locator('.found', { hasText: 'En attente' }).first().click();
    await page.getByRole('button', { name: 'Annuler ce travail' }).click();
    await expect(page.getByRole('dialog').getByText('Annulé', { exact: true })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await expect(page.locator('.found', { hasText: 'En attente' })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('vitesses de circulation', async ({ page }) => {
  const errors = await enter(page, 'vitesses');
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await expect(page.getByRole('button', { name: 'Envoyer 4 vitesses' })).toBeEnabled();
  await shot(page, 'admin-vitesses');
  await page.getByRole('textbox').fill('de,vers,kmh\n123,124,18\n124,125,abc');
  await expect(page.getByText('1 ligne ignorée')).toBeVisible();
  await expect(page.getByLabel('Appliquer tout de suite aux trajets')).not.toBeChecked();
  await page.getByRole('button', { name: 'Envoyer 1 vitesse' }).click();
  await page.getByRole('button', { name: 'Remplacer' }).click();
  await expect(page.getByText('1 vitesse enregistrée')).toBeVisible();
  expect(errors).toEqual([]);
});

test('clés : créer, utiliser, modifier, renouveler, annuler', async ({ page }) => {
  await enter(page, 'cles');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByLabel('Nom', { exact: true }).fill('Essai web');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('dialog').locator('pre')).toContainText('oam_pk_');
  await page.getByRole('button', { name: 'Utiliser dans cette application' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  const row = page.locator('li.option', { hasText: 'Essai web' }).first();
  try {
    // The whole application works with the key, map included.
    await page.getByRole('link', { name: 'Explorer' }).click();
    await page.getByRole('button', { name: 'Pharmacies' }).click();
    await expect(page.locator('.list .found').first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Pharmacies' })).toBeVisible();
    await shot(page, 'explorer-avec-cle');
    await page.getByRole('link', { name: 'Administration' }).click();
    await page.getByRole('button', { name: 'Clés' }).click();
    await row.getByRole('button', { name: 'Modifier' }).click();
    await page.getByLabel('Par jour').fill('5000');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(row).toContainText('par jour');
    await row.getByRole('button', { name: 'Utilisation' }).click();
    await expect(row.locator('.days')).toBeVisible();
    await shot(page, 'admin-cles');
    await row.getByRole('button', { name: 'Renouveler' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Renouveler' }).click();
    await expect(page.getByRole('dialog').locator('pre')).toContainText('oam_pk_');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  } finally {
    // Left active, the key would close the service to everyone without one.
    await row.getByRole('button', { name: 'Annuler la clé' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Annuler la clé' }).click();
    await expect(row).toContainText('Annulée');
  }
});
