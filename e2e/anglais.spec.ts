import { expect, test } from '@playwright/test';
import { open, pick, shot } from './helpers';

const SCREENS = [
  'explorer', 'trajet', 'tournee', 'zones', 'territoire', 'outils', 'outils/adresses', 'outils/trace', 'outils/image', 'outils/developpeurs',
  'outils/etat', 'hors-ligne', 'reglages', 'plus', 'admin', 'navigation',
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
    await page.goto(`/carte#/${screen}`);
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

/** Made-up answers: these screens need the code of a real service. */
const NOW = '2026-12-20T09:30:00Z';
const JOB = {
  id: 'j1', type: 'IMPORT_COUNTRY', countryId: 'c1', status: 'RUNNING', progress: 42, currentStep: 'places', createdAt: NOW, startedAt: NOW, endedAt: null, error: null,
  steps: [{ key: 'download', label: 'x', status: 'done', startedAt: NOW, endedAt: NOW }, { key: 'places', label: 'x', status: 'running' }, { key: 'merge', label: 'x', status: 'pending' }],
  logs: [{ at: NOW, level: 'info', message: 'ok' }],
};
const MALI = {
  id: 'c1', code: 'ML', name: 'Mali', status: 'READY', opsStatus: 'imported', updateSchedule: 'weekly', lastImportedAt: NOW, osmDataTimestamp: NOW, osmCheckedAt: NOW,
  counts: { places: 1, streets: 2, adminAreas: 3, localities: 4, total: 10 }, activeJob: { id: 'j1', type: 'IMPORT_COUNTRY', progress: 42 }, boundaries: { levels: [{ level: 1, count: 20 }], localities: 4 },
};
const DAY = { date: '2026-12-20', requests: 1200, units: 1200, errors: 3 };
const KEY = {
  id: 'k1', name: 'Shop', prefix: 'oam_pk_x', kind: 'PUBLIC', scopes: ['tiles', 'routing'], allowedOrigins: [], rpm: 60, dailyQuota: 5000, expiresAt: '2027-06-01T00:00:00Z', revokedAt: null, lastUsedAt: NOW, createdAt: NOW,
  usage: { todayUnits: 1, monthRequests: 1, monthUnits: 1, monthErrors: 0 },
};
const set = (value: string) => ({ value, source: 'admin', initial: value });
const ANSWERS: Array<[RegExp, unknown]> = [
  [/console\/overview/, { kpis: { requests30d: 1, units30d: 1, errors30d: 0, activeKeys: 1, totalKeys: 2, countriesCatalog: 54, countriesInstalled: 1, countriesReady: 1, placesTotal: 20118, customPlacesTotal: 3, runningJobs: 1 }, usageSeries: [DAY], usageByDomain: { tiles: 9 } }],
  [/console\/usage/, { days: [DAY], byDomain: { tiles: 900, routing: 300 }, totals: DAY }],
  [/console\/keys/, { data: [KEY, { ...KEY, id: 'k2', name: 'Old', kind: 'SECRET', scopes: [], rpm: 0, dailyQuota: null, expiresAt: null, revokedAt: NOW }] }],
  [/console\/settings/, { data: {
    settings: {
      OAM_BASEMAP_PROVIDER: { ...set('oam'), initial: 'protomaps' }, OAM_TILES_AFTER_IMPORT: set('true'), OAM_UPDATE_SCHEDULE: set('weekly'), OAM_UPDATE_WINDOW: set('01:00-05:00'), OAM_PROFILES: set('car,moto,truck'),
      OAM_ROUTING_AFTER_IMPORT: set('true'), OAM_TRAFFIC_PROFILE: set('urban'), OAM_ETA_FACTOR: set('1.2'), OAM_RATE_LIMIT_PER_MINUTE: set('0'),
    },
    features: { routing: true, navigation: true, eta: false },
    engines: [{ mode: 'driving', profile: 'car', answers: true }, { mode: 'truck', profile: 'truck', answers: false }], timezone: 'UTC',
  } }],
  [/geo\/catalog/, [{ code: 'ML', name: 'Mali', nameFr: 'Mali', region: 'west', installed: true, country: MALI }, { code: 'TD', name: 'Chad', nameFr: 'Tchad', region: 'central', installed: false, country: null }]],
  [/geo\/countries\/ML/, MALI], [/geo\/countries/, [MALI]], [/geo\/datasets/, { jobTypes: {} }],
  [/geo\/jobs\/active/, [JOB]], [/geo\/jobs\/j1/, JOB], [/geo\/jobs/, [JOB, { ...JOB, id: 'j2', type: 'REBUILD_ROUTING', status: 'FAILED', progress: 10 }]],
  [/geo\/places/, { data: [{ externalId: 'a', name: 'Relay', countryCode: 'ML', categorySlug: 'pharmacie', latitude: 12.64, longitude: -8, address: null, phone: null, website: null, openingHours: null, tags: null }] }],
];

test('l’administration est en anglais aussi', async ({ page }) => {
  test.slow();
  await page.route('**/oam-server/**', (route) => {
    const found = ANSWERS.find(([path]) => path.test(route.request().url()));
    return found ? route.fulfill({ json: found[1] }) : route.fulfill({ status: 404, json: {} });
  });
  await open(page, '/admin', '/carte');
  await page.getByLabel('Administration code').fill('made-up');
  await page.getByRole('button', { name: 'Enter' }).click();
  const visit = async (path: string, seen: string | RegExp) => {
    await page.goto(`/carte#/admin/${path}`);
    await expect(page.getByText(seen).first()).toBeVisible();
    await expect(page.locator('.loading')).toHaveCount(0);
    expect.soft((await page.locator('.panel').innerText()).split('\n').filter((line) => FRENCH.test(line)), path).toEqual([]);
    await shot(page, `en-admin-${path}`);
  };
  await visit('resume', 'out of 54 possible');
  await visit('pays', 'Other countries of Africa');
  await expect(page.getByText('Chad')).toBeVisible();
  await page.getByText('Mali').first().click();
  await expect(page.getByText('A job is already running for this country (42%).')).toBeVisible();
  await shot(page, 'en-admin-mali');
  await visit('travaux', 'A job is waiting or running. If it stays in the queue');
  await visit('lieux', 'Relay');
  await visit('cles', '1 request in 30 days.');
  await expect(page.getByText(/, until (May 31|Jun 1), 2027/)).toBeVisible();
  await visit('vitesses', 'One piece of road per line');
  await visit('fonctions', 'Turn-by-turn navigation');
  await visit('reglages', 'the same time as in Bamako');
});

test('changer de langue garde l’écran, et chaque langue parle la sienne', async ({ page }) => {
  await open(page, '/reglages', '/carte');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('link', { name: 'Français' }).click();
  await expect(page).toHaveURL(/\/fr\/carte#\/reglages$/);
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/carte#\/reglages$/);
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
});

test('une adresse et un trajet se lisent en anglais', async ({ page }) => {
  const errors = await open(page, '/explorer/point/12.6392,-8.0028', '/carte');
  await expect(page.getByText(/^Next to |^\d+ m (north|south|east|west)/).first()).toBeVisible();
  await page.goto('/carte#/trajet');
  await pick(page, 'Start', 'Hamdallaye');
  await pick(page, 'Destination', 'Missira');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await page.getByText('Steps of the route').click();
  await expect(page.getByText(/^(Turn|Head|Continue|Set off|Bear|At the roundabout)/).first()).toBeVisible();
  await page.goto('/carte#/outils/adresses');
  await page.getByText('Position → address').click();
  await page.getByRole('button', { name: 'Fill in an example' }).click();
  await page.getByRole('button', { name: /^Search 4 lines/ }).click();
  await expect(page.getByText('Next to BNDA', { exact: false }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
