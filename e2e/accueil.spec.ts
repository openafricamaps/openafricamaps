import { expect, test, type Page } from '@playwright/test';

async function openHome(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  return errors;
}

/** Scrolls inside the top scene, from 0 to 1. */
const scrollStage = (page: Page, part: number) => page.evaluate((at) => {
  const stage = document.querySelector<HTMLElement>('.stage')!;
  window.scrollTo({ top: (stage.offsetHeight - window.innerHeight) * at, behavior: 'instant' });
}, part);

test('accueil : le zoom raconte les cinq étapes, sans erreur', async ({ page }) => {
  const errors = await openHome(page);
  await expect(page.locator('.stage.is-ready')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Dites où vous êtes.');
  await expect(page.locator('.scale')).toContainText('km');
  for (const [part, title] of [[0.2, '54 pays'], [0.46, /83\s%/], [0.71, 'comme les gens parlent'], [1, 'propre chemin']] as const) {
    await scrollStage(page, part);
    await expect(page.locator('.caption').filter({ hasText: title })).toHaveCSS('opacity', '1');
  }
  expect(errors).toEqual([]);
});

test("accueil : survoler un pays donne son nom et sa commande", async ({ page }) => {
  await openHome(page);
  await expect(page.locator('.stage.is-ready')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2200);
  const { width, height } = page.viewportSize()!;
  await expect(async () => {
    await page.mouse.move(width * 0.72, height * 0.5 + Math.random() * 20);
    await expect(page.locator('.country')).toContainText('oam import', { timeout: 500 });
  }).toPass();
});

test('accueil : la même adresse change de langue', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Kiswahili' }).click();
  await expect(page.locator('.spoken')).toContainText('Mita 50');
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('.spoken')).toHaveAttribute('dir', 'rtl');
});

test('accueil : les liens mènent à la carte', async ({ page }) => {
  await openHome(page);
  await page.locator('.caption-first').getByRole('link', { name: 'Ouvrir la carte' }).click();
  await expect(page).toHaveURL(/\/carte/);
  await expect(page.locator('.map canvas')).toBeVisible();
  await page.goto('/');
  await page.locator('.screens').getByRole('link', { name: 'Essayer' }).nth(2).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tournée' })).toBeVisible();
});

test('accueil : tout reste lisible sans 3D et sans animations', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.locator('.stage-still')).toBeVisible();
  await scrollStage(page, 0.46);
  await expect(page.locator('.caption').filter({ hasText: /83\s%/ })).toHaveCSS('opacity', '1');
  await expect(page.getByRole('heading', { name: 'Où on en est, sans embellir.' })).toHaveCSS('opacity', '1');
  await context.close();
});

test('accueil : la page tient dans la largeur, du téléphone au grand écran', async ({ page }) => {
  for (const width of [360, 390, 768, 1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
});
