import { expect, test, type Page } from '@playwright/test';
import { open, shot } from './helpers';

/** Changes the settings of the service: only runs when a test service gives its code. */
const CODE = process.env.E2E_ADMIN_CODE ?? '';
test.skip(!CODE, "E2E_ADMIN_CODE est vide : les essais d'administration sont passés.");
test.describe.configure({ mode: 'serial' });

async function enter(page: Page, tab: string): Promise<string[]> {
  const errors = await open(page, `/admin/${tab}`);
  await page.getByLabel("Code d'administration").fill(CODE);
  await page.getByRole('button', { name: 'Entrer' }).click();
  return errors;
}
const menu = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' });

test('éteindre une fonction la retire du site, puis la rallumer', async ({ page }) => {
  const errors = await enter(page, 'fonctions');
  await expect(menu(page).getByRole('link', { name: 'Hors ligne' })).toBeVisible();
  await page.getByRole('switch', { name: /^Hors ligne/ }).uncheck();
  await expect(menu(page).getByRole('link', { name: 'Hors ligne' })).toBeHidden();
  await expect(page.getByRole('switch', { name: /^Hors ligne/ })).not.toBeChecked();

  await page.getByRole('switch', { name: /^Trajets/ }).uncheck();
  await expect(menu(page).getByRole('link', { name: 'Trajet', exact: true })).toBeHidden();
  await expect(menu(page).getByRole('link', { name: 'Tournée' })).toBeHidden();
  await expect(page.getByRole('switch', { name: /^Tournées/ })).toBeDisabled();
  await shot(page, 'admin-fonctions');

  await page.goto('/fr/carte#/trajet');
  await expect(page.getByText('Cette fonction est éteinte sur ce service.')).toBeVisible();
  await page.goto('/fr/carte#/zones');
  await expect(page.getByRole('button', { name: 'Cercle' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Temps de trajet' })).toHaveCount(0);

  await page.goto('/fr/carte#/admin/fonctions');
  await page.getByRole('switch', { name: /^Trajets/ }).check();
  await page.getByRole('switch', { name: /^Hors ligne/ }).check();
  await expect(menu(page).getByRole('link', { name: 'Trajet', exact: true })).toBeVisible();
  await expect(menu(page).getByRole('link', { name: 'Hors ligne' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('changer le fournisseur, la fréquence et les moyens de transport, puis revenir', async ({ page }) => {
  const errors = await enter(page, 'reglages');
  await page.getByLabel('Fournisseur').selectOption('oam');
  await page.getByLabel('Fréquence').selectOption('daily');
  await page.getByLabel('Entre', { exact: true }).fill('01:30');
  await page.getByRole('switch', { name: 'À pied' }).check();
  await expect(page.getByText(/sans moteur : à pied/)).toBeVisible();
  await page.getByRole('switch', { name: 'À pied' }).uncheck();
  await page.getByRole('switch', { name: 'Moto', exact: true }).uncheck();
  await shot(page, 'admin-reglages');
  await page.getByRole('button', { name: 'Enregistrer 4 changements' }).click();
  await expect(page.getByText('Réglages enregistrés')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refaire la carte maintenant' })).toBeVisible();

  // Kept by the service, not by the page.
  await page.reload();
  await expect(page.getByLabel('Fournisseur')).toHaveValue('oam');
  await expect(page.getByLabel('Fréquence')).toHaveValue('daily');
  await expect(page.getByLabel('Entre', { exact: true })).toHaveValue('01:30');

  // Only the car is left: there is nothing to choose.
  await page.goto('/fr/carte#/trajet');
  await expect(page.getByRole('heading', { name: 'Trajet' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Moyen de transport' })).toHaveCount(0);

  await page.goto('/fr/carte#/admin/reglages');
  await page.getByRole('switch', { name: 'Moto', exact: true }).check();
  for (const back of await page.getByRole('button', { name: /Revenir à la valeur de départ/ }).all()) await back.click({ trial: true });
  await page.getByRole('button', { name: /départ : Protomaps/ }).click();
  await page.getByRole('button', { name: /départ : chaque semaine/ }).click();
  await page.getByRole('button', { name: /départ : 02:00-05:00/ }).click();
  await page.getByRole('button', { name: 'Enregistrer 4 changements' }).click();
  await expect(page.getByLabel('Fournisseur')).toHaveValue('protomaps');
  await page.goto('/fr/carte#/trajet');
  await expect(page.getByRole('group', { name: 'Moyen de transport' }).getByRole('button')).toHaveText(['Moto', 'Voiture']);
  expect(errors).toEqual([]);
});

test('une valeur impossible est refusée sans rien changer', async ({ page }) => {
  await enter(page, 'reglages');
  await page.getByLabel('Fréquence').selectOption('cron');
  await page.getByLabel('Moment, au format cron').fill('lundi matin');
  await page.getByRole('button', { name: 'Enregistrer 1 changement' }).click();
  await expect(page.getByText(/Valeur refusée, rien n'a changé/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Fréquence')).toHaveValue('weekly');
});
