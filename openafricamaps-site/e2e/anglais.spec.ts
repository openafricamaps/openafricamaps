import { expect } from '@playwright/test';
import { open, pick, shot, test } from './helpers';

const SCREENS = [
  'explorer', 'trajet', 'tournee', 'zones', 'territoire', 'outils', 'outils/adresses', 'outils/trace', 'outils/image', 'outils/developpeurs',
  'hors-ligne', 'reglages', 'plus', 'navigation',
];
/** Words no English sentence contains. */
const FRENCH = /(?<!\p{L})(le|les|des|une|du|sur|dans|pour|avec|votre|vos|est|sont|carte|lieux?|trajets?|tournée|réglages|rechercher|aucune?|ajouter|départ|arrivée|depuis|à)(?!\p{L})/iu;

test('chaque écran est en anglais, sans mot français oublié', async ({ page }) => {
  test.slow();
  const errors = await open(page, '/explorer', '/carte');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('The map | OpenAfricaMaps');
  const left: string[] = [];
  for (const screen of SCREENS) {
    await page.goto(`/carte/${screen}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.loading')).toHaveCount(0);
    const texts = await page.locator('.app').evaluate((app) => {
      const own = [...app.querySelectorAll('button, a, label, p, h1, h2, h3, dt, th, summary, legend, option, .hint, .field-label')].map((item) => item.textContent ?? '');
      const named = [...app.querySelectorAll('[aria-label], [placeholder], [title]')].flatMap((item) => ['aria-label', 'placeholder', 'title'].map((name) => item.getAttribute(name) ?? ''));
      return [...new Set([...own, ...named])];
    });
    left.push(...texts.filter((text) => text !== 'Français' && FRENCH.test(text)).map((text) => `${screen}: ${text.slice(0, 90)}`));
    await shot(page, `en-${screen.replace('/', '-')}`);
  }
  expect(left).toEqual([]);
  expect(errors).toEqual([]);
});

test('changer de langue garde l’écran, et chaque langue parle la sienne', async ({ page }) => {
  await open(page, '/reglages', '/carte');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('link', { name: 'Français' }).click();
  await expect(page).toHaveURL(/\/fr\/carte\/reglages$/);
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/carte\/reglages$/);
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
});

test('une adresse et un trajet se lisent en anglais', async ({ page }) => {
  const errors = await open(page, '/explorer/point#12.6392,-8.0028', '/carte');
  await expect(page.getByText(/^Next to |^\d+ m (north|south|east|west)/).first()).toBeVisible();
  await page.goto('/carte/trajet');
  await pick(page, 'Start', 'Hamdallaye');
  await pick(page, 'Destination', 'Missira');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await page.getByText('Steps of the route').click();
  await expect(page.getByText(/^(Turn|Head|Continue|Set off|Bear|At the roundabout)/).first()).toBeVisible();
  await page.goto('/carte/outils/adresses');
  await page.getByText('Position → address').click();
  await page.getByRole('button', { name: 'Fill in an example' }).click();
  await page.getByRole('button', { name: /^Search 4 lines/ }).click();
  await expect(page.getByText('Next to BNDA', { exact: false }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
