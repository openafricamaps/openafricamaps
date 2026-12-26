import { expect, test, type Page } from '@playwright/test';

async function openHome(page: Page, path = '/fr'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(path);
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
  // The list still moves after the wheel: the press may land on the next question.
  await expect(async () => {
    await zone.getByRole('button').click();
    await expect(zone).toHaveClass('is-shown', { timeout: 1500 });
    await page.waitForTimeout(500);
    await expect(zone).toHaveClass('is-shown', { timeout: 100 });
  }).toPass();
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
  await expect(page.locator('#feedback [role=alert]')).toContainText('réessayez');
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
  await page.goto('/fr');
  await page.locator('.screens').getByRole('link', { name: 'Essayer' }).nth(2).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tournée' })).toBeVisible();
});

test('accueil : tout reste lisible sans 3D et sans animations', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/fr');
  await expect(page.locator('.stage-still')).toBeVisible();
  await page.locator('.name-scene').scrollIntoViewIfNeeded();
  await expect(page.locator('.name-scene > p')).toBeVisible();
  await scrollStage(page, 0.46);
  await expect(page.locator('.caption').filter({ hasText: 'rue par rue' })).toHaveCSS('opacity', '1');
  await expect(page.getByRole('heading', { name: 'Où on en est, sans embellir.' })).toHaveCSS('opacity', '1');
  await context.close();
});

test('accueil : la page tient dans la largeur, du téléphone au grand écran', async ({ page }) => {
  for (const width of [360, 390, 768, 1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/fr');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
});

test('accueil : anglais par défaut, et le choix de la langue garde la page', async ({ page }) => {
  const errors = await openHome(page, '/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('The map platform for Africa.');
  await expect(page.locator('main')).not.toContainText(/ (les|des|votre|une) /);
  const bar = page.getByRole('banner');
  await expect(async () => {
    await bar.getByRole('button', { name: 'Language: English' }).click();
    await expect(page.getByRole('menuitem', { name: 'Français' })).toBeVisible({ timeout: 800 });
  }).toPass();
  await page.getByRole('menuitem', { name: 'Français' }).click();
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await bar.getByRole('link', { name: 'Docs' }).click();
  await expect(page).toHaveURL(/\/fr\/docs$/);
  expect(errors).toEqual([]);
});

test('accueil : la consigne pour un agent est copiée, au clavier aussi', async ({ page }) => {
  await openHome(page, '/');
  const agents = page.locator('#install .agents');
  // From the link just before: what has not appeared yet can still be reached.
  await page.locator('#install').getByRole('link', { name: 'Read the documentation' }).focus();
  const codex = agents.getByRole('button', { name: 'Copy the prompt for Codex' });
  await expect(async () => {
    await page.keyboard.press('Tab');
    await expect(codex).toBeFocused({ timeout: 200 });
  }).toPass({ timeout: 5000 });
  await codex.press('Enter');
  await expect(agents.getByRole('status')).toContainText('Prompt for Codex copied');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain('/llms.txt');
  expect(prompt).toContain('AGENTS.md');
});

test('accueil : le second bouton du haut donne la liste des agents', async ({ page }) => {
  const errors = await openHome(page, '/');
  const button = page.locator('.stage').getByRole('button', { name: 'Build with your agent' });
  const status = page.locator('.stage').getByRole('status');
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await expect(async () => {
    await button.click();
    await expect(page.getByRole('menuitem')).toHaveText(['Claude Code', 'Codex', 'Cursor', 'Gemini CLI', 'GitHub Copilot', 'Another agent'], { timeout: 1000 });
  }).toPass();
  await page.getByRole('menuitem', { name: 'Gemini CLI' }).click();
  await expect(status).toContainText('Prompt for Gemini CLI copied');
  expect(await copied()).toContain('GEMINI.md');
  // The last one, with the keyboard.
  await button.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(status).toContainText('Prompt copied');
  expect(await copied()).toContain('the instructions file you read');
  expect(errors).toEqual([]);
});

test('accueil : le nom en 3D s’anime, s’arrête, et reste fixe sans animations', async ({ page, browser }) => {
  const errors = await openHome(page, '/');
  const scene = page.locator('.name-scene');
  await scene.scrollIntoViewIfNeeded();
  await expect(scene).toHaveClass(/is-ready/, { timeout: 15_000 });
  const picture = async () => (await scene.locator('canvas').screenshot()).toString('base64');
  const before = await picture();
  await page.waitForTimeout(700);
  expect(await picture()).not.toBe(before);
  await page.getByRole('button', { name: 'Pause the animation' }).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  const stopped = await picture();
  await page.waitForTimeout(700);
  expect(await picture()).toBe(stopped);
  expect(errors).toEqual([]);

  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const quiet = await context.newPage();
  await quiet.goto('/');
  await quiet.locator('.name-scene').scrollIntoViewIfNeeded();
  await expect(quiet.locator('.name-scene')).toHaveClass(/is-ready/, { timeout: 15_000 });
  await expect(quiet.getByRole('button', { name: 'Pause the animation' })).toHaveCount(0);
  await context.close();
});
