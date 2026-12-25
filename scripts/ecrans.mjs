/**
 * Takes the pictures of the application shown on the home page:
 * node scripts/ecrans.mjs   (the site and the service must be running)
 */
import { chromium } from '@playwright/test';

const SITE = process.env.SITE_URL ?? 'http://localhost:5190';
const browser = await chromium.launch({ channel: 'msedge' });

const pick = async (page, field, text) => {
  await page.getByRole('combobox', { name: field, exact: true }).fill(text);
  await page.getByRole('option').first().click();
};
const press = (page, name) => page.getByRole('button', { name }).first().click();

const SCREENS = {
  chercher: ['/explorer', async (page) => {
    await page.getByRole('combobox', { name: 'Rechercher' }).fill('pharmacie hamdallaye');
    await page.keyboard.press('Enter');
    await page.locator('.list .found').first().click();
  }],
  aller: ['/trajet', async (page) => {
    await pick(page, 'Départ', 'Hamdallaye');
    await pick(page, 'Arrivée', 'Missira');
    await page.getByRole('button', { name: 'Démarrer' }).waitFor();
  }],
  livrer: ['/tournee', async (page) => {
    for (const place of ['Hamdallaye', 'Missira', 'Badalabougou', 'Lafiabougou']) await pick(page, 'Ajouter un arrêt', place);
    await press(page, 'Trouver le meilleur ordre');
    await page.getByRole('heading', { name: 'Ordre conseillé' }).waitFor();
  }],
  mesurer: ['/zones', async (page) => {
    await press(page, 'Prendre le centre de la carte');
    await page.getByRole('heading', { name: /lieux? dans la zone/ }).waitFor();
  }],
  'hors-ligne': ['/hors-ligne', async (page) => {
    await press(page, 'Télécharger');
    await page.getByText('À jour').waitFor({ timeout: 30_000 });
    await press(page, 'Utiliser');
    await page.getByRole('link', { name: 'Explorer' }).click();
    await press(page, 'Pharmacies');
    await page.locator('.list .found').first().waitFor();
  }],
};

const SIZES = [
  { suffix: '', viewport: { width: 1240, height: 800 }, deviceScaleFactor: 1.5 },
  { suffix: '-telephone', viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
const only = process.argv[2]; // One picture, when only one has to be taken again.
const wanted = Object.entries(SCREENS).flatMap(([name, [path, act]]) => SIZES.map(({ suffix, ...size }) => ({ name: name + suffix, path, act, size })));
await Promise.all(wanted.filter(({ name }) => !only || name === only).map(async ({ name, path, act, size }) => {
  const page = await browser.newPage({ ...size, colorScheme: 'light' });
  // The label of the development server has nothing to do on the pictures.
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: 'nextjs-portal { display: none; }' }))));
  await page.goto(`${SITE}/carte#${path}`);
  try {
    await act(page);
    await page.waitForTimeout(6000); // The map finishes, and the messages go away.
    await page.screenshot({ path: `src/accueil/ecrans/${name}.jpg`, type: 'jpeg', quality: 86 });
    console.log(name);
  } catch (error) {
    console.error(name, error.message.split('\n').slice(0, 4).join(' '));
    process.exitCode = 1;
  }
}));
await browser.close();
