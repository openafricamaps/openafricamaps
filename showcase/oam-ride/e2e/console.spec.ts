import type { Page } from '@playwright/test';
import type { DriverProfile, FareRule } from '../contract/index.js';
import { ADMIN, call, CLIENT, CONSOLE, expect, newDriver, PASSWORD, signIn, test, watch } from './world.js';

async function enter(page: Page, phone: string): Promise<void> {
  await page.goto(CONSOLE);
  await page.getByLabel('Numéro de téléphone').fill(phone);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Prendre le poste' }).click();
}

const menu = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name }).click();

test('un client n’entre pas dans la console', async ({ page }) => {
  await enter(page, CLIENT);
  await expect(page.getByText(/n’est pas celui du central/)).toBeVisible();
  await page.goto(`${CONSOLE}/chauffeurs`);
  await expect(page).toHaveURL(/connexion/);
});

test('le central valide un dossier, suspend, change un tarif, et le journal garde tout', async ({ page }) => {
  const errors = watch(page);
  const driver = await newDriver();
  const profile = () => call<DriverProfile>('GET', '/driver', driver.token);

  await enter(page, ADMIN);
  await expect(page.getByRole('heading', { name: 'Courses en cours' })).toBeVisible();
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();

  // Le dossier.
  await menu(page, 'Chauffeurs');
  const file = page.getByRole('listitem').filter({ hasText: driver.name });
  await expect(file).toContainText(driver.plate);
  await file.getByRole('button', { name: 'Valider' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText(`${driver.name} peut travailler.`)).toBeVisible();
  expect((await profile()).review).toBe('approved');

  // La suspension demande une raison, que le chauffeur lira.
  await page.getByLabel('Chercher un chauffeur').fill(driver.plate);
  await page.getByLabel('Chercher un chauffeur').press('Enter');
  await page.getByRole('link', { name: driver.name }).click();
  await page.getByRole('button', { name: 'Suspendre' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Suspendre' }).click();
  await expect(dialog.getByText('Écrivez la raison en quelques mots.')).toBeVisible();
  await dialog.getByLabel('Raison, lue par le chauffeur').fill('Assurance expirée');
  await dialog.getByRole('button', { name: 'Suspendre' }).click();
  await expect(page.getByText(`${driver.name} est suspendu.`)).toBeVisible();
  expect(await profile()).toMatchObject({ review: 'suspended', reviewNote: 'Assurance expirée' });

  // Un tarif, puis son retour.
  const admin = await signIn(ADMIN);
  const base = async () => (await call<FareRule[]>('GET', '/admin/fares', admin)).find(({ kind }) => kind === 'moto')!.base;
  const before = await base();
  await menu(page, 'Tarifs');
  const moto = page.getByRole('region', { name: 'Moto' });
  for (const value of [before + 50, before]) {
    await moto.getByLabel('Prise en charge').fill(String(value));
    await moto.getByRole('button', { name: 'Enregistrer' }).click();
    await expect.poll(base).toBe(value);
    await expect(moto.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  }

  await menu(page, 'Statistiques');
  await expect(page.getByRole('heading', { name: 'Courses par jour' })).toBeVisible();
  await menu(page, 'Journal');
  await expect(page.getByText(driver.name).first()).toBeVisible();
  await expect(page.getByText('Assurance expirée').first()).toBeVisible();
  expect(errors).toEqual([]);
});
