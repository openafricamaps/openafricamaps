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
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('La plateforme de cartes de l’Afrique.');
  await expect(page.locator('.scale')).toContainText('km');
  for (const [part, title] of [[0.2, '54 pays'], [0.46, 'rue par rue'], [0.71, 'jusqu’à la rue'], [1, 'vous y emmène']] as const) {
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

test('accueil : chaque question a son dessin, au défilement et au clic', async ({ page }) => {
  await openHome(page);
  const questions = page.locator('.questions li');
  await expect(questions).toHaveCount(12);
  const tour = questions.filter({ hasText: 'Ordonner une tournée' });
  await tour.getByRole('button').click();
  await expect(tour).toHaveClass('is-shown');
  await expect(tour.locator('p')).toBeInViewport();
  await expect(page.locator('.power-map .stop')).toHaveCount(7);
  await expect(async () => {
    await page.mouse.wheel(0, 100);
    await expect(questions.filter({ hasText: 'Voir jusqu’où on va' })).toHaveClass('is-shown', { timeout: 300 });
  }).toPass();
  await expect(page.locator('.power-map .zone')).toHaveCount(3);
  const zone = questions.filter({ hasText: 'Savoir qui est dans la zone' });
  await zone.getByRole('button').click();
  await expect(page.locator('.power-map .dot')).toHaveCount(10);
  await zone.getByRole('link', { name: 'Geofencing API' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('OpenAfricaMaps Geofencing API');
});

test('accueil : un avis part, et un échec garde le texte', async ({ page }) => {
  await openHome(page);
  let sent: unknown;
  let status = 500;
  await page.route('**/avis', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status });
  });
  const message = page.getByLabel('Votre avis');
  await message.fill('Il manque une pharmacie.');
  await page.getByLabel('Pays à ouvrir ensuite').selectOption({ label: 'Sénégal' });
  await page.getByRole('button', { name: 'Envoyer mon avis' }).click();
  await expect(page.locator('#avis [role=alert]')).toContainText('réessayez');
  await expect(message).toHaveValue('Il manque une pharmacie.');
  status = 204;
  await page.getByRole('button', { name: 'Envoyer mon avis' }).click();
  await expect(page.getByRole('heading', { name: 'Bien arrivé. Merci !' })).toBeVisible();
  expect(sent).toMatchObject({ message: 'Il manque une pharmacie.', country: 'SN' });
});

test('accueil : le serveur refuse un avis vide ou venu d’un autre site', async ({ request, baseURL }) => {
  const post = (data: object, origin: string) => request.post('/avis', { data, headers: { origin } });
  expect((await post({ message: 'Bonjour' }, 'https://exemple.test')).status()).toBe(403);
  expect((await post({ message: '  ' }, new URL(baseURL!).origin)).status()).toBe(400);
  expect((await post({ message: 'x'.repeat(20_000) }, new URL(baseURL!).origin)).status()).toBe(413);
});

test('accueil : le guidage change de langue', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Kiswahili' }).click();
  await expect(page.locator('.spoken')).toContainText('Baada ya mita 400');
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('.spoken')).toHaveAttribute('dir', 'rtl');
});

test('accueil : les liens mènent à la carte', async ({ page }) => {
  await openHome(page);
  await page.locator('.caption-first').getByRole('link', { name: 'Essayer la carte' }).click();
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
  await expect(page.locator('.caption').filter({ hasText: 'rue par rue' })).toHaveCSS('opacity', '1');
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
