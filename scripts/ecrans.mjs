/**
 * Takes the pictures of the application shown on the home page:
 * node scripts/ecrans.mjs [en|fr] [name]   (the site and the service must be running)
 */
import { chromium } from '@playwright/test';

const SITE = process.env.SITE_URL ?? 'http://localhost:5190';
const browser = await chromium.launch({ channel: 'msedge' });

const pick = async (page, field, text) => {
  await page.getByRole('combobox', { name: field, exact: true }).fill(text);
  await page.getByRole('option').first().click();
};
const press = (page, name, exact = false) => page.getByRole('button', { name, exact }).first().click();

const screensIn = (t) => ({
  chercher: ['/explorer', async (page) => {
    await page.getByRole('combobox', { name: t('Search', 'Rechercher'), exact: true }).fill('pharmacie hamdallaye');
    await page.keyboard.press('Enter');
    await page.locator('.list .found').first().click();
  }],
  aller: ['/trajet', async (page) => {
    await pick(page, t('Start', 'Départ'), 'Hamdallaye');
    await pick(page, t('Destination', 'Arrivée'), 'Missira');
    await page.getByRole('button', { name: t('Start', 'Démarrer') }).waitFor();
  }],
  livrer: ['/tournee', async (page) => {
    for (const place of ['Hamdallaye', 'Missira', 'Badalabougou', 'Lafiabougou']) await pick(page, t('Add a stop', 'Ajouter un arrêt'), place);
    await press(page, t('Find the best order', 'Trouver le meilleur ordre'));
    await page.getByRole('heading', { name: t('Suggested order', 'Ordre conseillé') }).waitFor();
  }],
  mesurer: ['/zones', async (page) => {
    await press(page, t('Take the center of the map', 'Prendre le centre de la carte'));
    await page.getByRole('heading', { name: t(/places? in the zone/, /lieux? dans la zone/) }).waitFor();
  }],
  'hors-ligne': ['/hors-ligne', async (page) => {
    await press(page, t('Download', 'Télécharger'));
    await page.getByText(t('Up to date', 'À jour')).waitFor({ timeout: 30_000 });
    await press(page, t('Use', 'Utiliser'), true);
    await page.getByRole('link', { name: t('Explore', 'Explorer') }).click();
    await press(page, 'Pharmacies');
    await page.locator('.list .found').first().waitFor();
  }],
});

const SIZES = [
  { suffix: '', viewport: { width: 1240, height: 800 }, deviceScaleFactor: 1.5 },
  { suffix: '-telephone', viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
// One language or one picture, when the rest has not changed.
const [lang, only] = ['en', 'fr'].includes(process.argv[2]) ? process.argv.slice(2) : [undefined, process.argv[2]];
const PAGES = { en: ['/carte', (en) => en], fr: ['/fr/carte', (_, fr) => fr] };
const wanted = Object.entries(PAGES).filter(([id]) => !lang || id === lang).flatMap(([id, [page, t]]) =>
  Object.entries(screensIn(t)).flatMap(([name, [path, act]]) =>
    SIZES.map(({ suffix, ...size }) => ({ name: name + suffix, file: `${id}/${name}${suffix}`, address: `${page}#${path}`, act, size }))));
await Promise.all(wanted.filter(({ name }) => !only || name === only).map(async ({ file, address, act, size }) => {
  const page = await browser.newPage({ ...size, colorScheme: 'light' });
  // The label of the development server has nothing to do on the pictures.
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: 'nextjs-portal { display: none; }' }))));
  await page.goto(`${SITE}${address}`);
  try {
    await act(page);
    await page.waitForTimeout(6000); // The map finishes, and the messages go away.
    await page.screenshot({ path: `src/accueil/ecrans/${file}.jpg`, type: 'jpeg', quality: 86 });
    console.log(file);
  } catch (error) {
    console.error(file, error.message.split('\n').slice(0, 4).join(' '));
    process.exitCode = 1;
  }
}));
await browser.close();
