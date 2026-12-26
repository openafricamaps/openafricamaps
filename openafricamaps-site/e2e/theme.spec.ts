import { expect, test, type Page } from '@playwright/test';

const NIGHT = 'rgb(22, 17, 15)';
const WHITE = 'rgb(255, 255, 255)';
const face = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

/** Opens the menu even when the page has just come, then picks. */
async function pick(page: Page, button: RegExp, name: string) {
  const item = page.getByRole('menuitemradio', { name });
  await expect(async () => {
    await page.getByRole('button', { name: button }).click();
    await expect(item).toBeVisible({ timeout: 800 });
  }).toPass();
  await item.click();
  await expect(item).toBeHidden();
}

test('thème : comme l’appareil, puis choisi, puis gardé', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

  await page.goto('/docs/places');
  expect(await face(page)).toBe(WHITE);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => face(page)).toBe(NIGHT);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#16110f');

  await pick(page, /^Theme: System/, 'Light');
  expect(await face(page)).toBe(WHITE);
  await page.reload();
  expect(await face(page)).toBe(WHITE);

  await pick(page, /^Theme: Light/, 'Dark');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await face(page)).toBe(NIGHT);
  // Another page, then the other language: the choice stays.
  await page.getByRole('navigation', { name: 'Documentation menu' }).getByRole('link', { name: 'Get started' }).click();
  await expect(page).toHaveURL(/get-started$/);
  expect(await face(page)).toBe(NIGHT);
  await page.goto('/fr/docs');
  await expect(page.getByRole('button', { name: 'Thème : Sombre' }).or(page.getByRole('button', { name: 'Thème: Sombre' }))).toBeVisible();
  expect(await face(page)).toBe(NIGHT);

  await pick(page, /^Thème/, 'Système');
  expect(await face(page)).toBe(WHITE);
  expect(errors).toEqual([]);
});

test('thème : une page sombre ne commence pas en blanc', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('oam.docs.theme', 'dark'));
  // Without the scripts of the page: only what is read before the first paint.
  await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
  await page.goto('/docs', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => face(page)).toBe(NIGHT);
});

test('thème : au clavier, et dans un autre onglet', async ({ page, context }) => {
  await page.goto('/docs');
  const other = await context.newPage();
  await other.goto('/docs/routes');
  await page.bringToFront();
  await expect(async () => {
    await page.getByRole('button', { name: /^Theme/ }).press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Dark' })).toBeVisible({ timeout: 800 });
  }).toPass();
  await expect(page.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('d');
  await page.keyboard.press('Enter');
  await expect.poll(() => face(page)).toBe(NIGHT);
  await expect(page.getByRole('button', { name: 'Theme: Dark' })).toBeFocused();
  await expect.poll(() => face(other)).toBe(NIGHT);
});
