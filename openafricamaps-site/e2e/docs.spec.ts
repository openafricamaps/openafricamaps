import { expect, test, type Page } from '@playwright/test';

/** Opens the search from the keyboard, even when the page has just come. */
async function search(page: Page, words: string) {
  const field = page.getByRole('combobox');
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(field).toBeVisible({ timeout: 800 });
  }).toPass();
  await field.fill(words);
}

test('documentation : chercher partout, changer de langage, garder ce choix', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/docs');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('main').getByRole('link', { name: /API$/ })).toHaveCount(15);

  await search(page, 'several couriers');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('option').first().click();
  await expect(page).toHaveURL(/route-optimization#fleet$/);
  const fleet = page.locator('#fleet');
  await expect(fleet.getByRole('heading', { level: 2 })).toBeInViewport();
  await expect(fleet.getByRole('tabpanel')).toContainText('oam.optimizeFleet({');

  await fleet.getByRole('tab', { name: 'JavaScript' }).press('ArrowRight');
  await expect(fleet.getByRole('tab', { name: 'React Native' })).toBeFocused();
  await fleet.getByRole('tab', { name: 'Laravel' }).click();
  // The name written on the moving key covers the name of the tab.
  const [tab, copy] = await fleet.getByRole('tablist').evaluate((list) => {
    const written = [...list.querySelectorAll('[role="tab"], [aria-hidden] span')].filter((one) => one.textContent === 'Laravel' && !one.children.length);
    return written.map((one) => Math.round(one.getBoundingClientRect().left));
  });
  expect(Math.abs(tab - copy)).toBeLessThanOrEqual(1);
  await expect(fleet.getByRole('tabpanel')).toContainText('Oam::optimizeFleet(');
  await fleet.getByRole('button', { name: 'Copy' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Oam::optimizeFleet(');

  await page.goto('/docs/time-zone');
  await expect(page.getByRole('tabpanel')).toContainText('Oam::timeZone(');
  expect(errors).toEqual([]);
});

test('documentation : la recherche au clavier, sans résultat, puis refermée', async ({ page }) => {
  await page.goto('/fr/docs');
  await search(page, 'xylophone');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Rien');
  await page.getByRole('combobox').fill('429');
  await expect(page.getByRole('option').first()).toBeVisible();
  // The first press empties the field, the second one closes.
  await page.getByRole('combobox').press('Escape');
  await expect(page.getByRole('combobox')).toHaveValue('');
  await page.getByRole('combobox').press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await search(page, 'Places API');
  await expect(page.getByRole('option').first()).toContainText('Places API');
  await page.getByRole('combobox').press('Enter');
  await expect(page).toHaveURL(/\/fr\/docs\/places$/);
});

test('documentation : le menu se ferme, reste fermé, et se rouvre', async ({ page }) => {
  await page.goto('/docs/places');
  const menu = page.getByRole('navigation', { name: 'Documentation menu' });
  await expect(menu).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: 'Close the menu' }).click({ timeout: 800 });
    await expect(menu).toBeHidden({ timeout: 1500 });
  }).toPass();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open the menu' })).toBeVisible();
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await expect(menu).toBeVisible();
  // A group folds away.
  await menu.getByRole('button', { name: 'Guides' }).click();
  await expect(menu.getByRole('link', { name: 'Get started' })).toBeHidden();
});

test('documentation : un onglet par SDK, sous une seule entrée du menu', async ({ page }) => {
  await page.goto('/docs/more-sdks');
  await expect(page).toHaveURL(/\/docs\/sdks$/);
  const tabs = page.getByRole('main').getByRole('navigation', { name: 'SDKs' });
  await expect(tabs.getByRole('link')).toHaveCount(7);
  await tabs.getByRole('link', { name: 'Kotlin' }).click();
  await expect(page).toHaveURL(/\/docs\/kotlin$/);
  await expect(tabs.getByRole('link', { name: 'Kotlin' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Kotlin');
  await expect(page.getByRole('link', { name: 'Package on Maven Central' })).toHaveAttribute('href', 'https://central.sonatype.com/artifact/io.github.openafricamaps/openafricamaps-android');
  await expect(page.getByRole('navigation', { name: 'Documentation menu' }).locator('[data-active]')).toHaveText('SDKs');
  await tabs.getByRole('link', { name: 'JavaScript' }).click();
  await expect(page.getByRole('link', { name: 'Package on npm' })).toHaveAttribute('href', 'https://www.npmjs.com/package/@openafricamaps/sdk');
  await tabs.getByRole('link', { name: 'Laravel' }).click();
  await expect(page.getByRole('link', { name: 'Package on Packagist' })).toHaveAttribute('href', 'https://packagist.org/packages/openafricamaps/laravel');
  await tabs.getByRole('link', { name: 'Swift' }).click();
  await expect(page.getByRole('link', { name: 'Swift package' })).toHaveAttribute('href', 'https://github.com/openafricamaps/openafricamaps-swift');
  await tabs.getByRole('link', { name: 'Flutter' }).click();
  await expect(page.getByRole('link', { name: 'Package on pub.dev' })).toHaveAttribute('href', 'https://pub.dev/packages/openafricamaps');
});

test('documentation : changer de langue garde la page', async ({ page }) => {
  await page.goto('/docs/migrate');
  await expect(async () => {
    await page.getByRole('button', { name: 'Language: English' }).click();
    await expect(page.getByRole('menuitem', { name: 'Français' })).toBeVisible({ timeout: 800 });
  }).toPass();
  await page.getByRole('menuitem', { name: 'Français' }).click();
  await expect(page).toHaveURL(/\/fr\/docs\/migrer$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  // The addresses from before the English version.
  await page.goto('/docs/demarrer');
  await expect(page).toHaveURL(/\/fr\/docs\/demarrer$/);
});

test('documentation : la page et sa consigne se copient pour un agent', async ({ page, request }) => {
  await page.goto('/docs/geofencing');
  const open = async () => expect(async () => {
    await page.getByRole('button', { name: 'Use with an agent' }).click();
    await expect(page.getByRole('menuitem', { name: 'Claude Code' })).toBeVisible({ timeout: 800 });
  }).toPass();
  await open();
  await page.getByRole('menuitem', { name: 'Claude Code' }).click();
  await expect(page.locator('.page-menu [role=status]')).toContainText('Claude Code');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain('/v1/regions/geofence');
  expect(prompt).toContain('CLAUDE.md');
  for (const [address, words] of [['/docs/geofencing.md', '# OpenAfricaMaps Geofencing API'], ['/fr/docs/demarrer.md', '# '], ['/llms.txt', '/docs/places.md'], ['/fr/llms.txt', '/fr/docs/places.md'], ['/llms-full.txt', 'Geofencing API']]) {
    const answer = await request.get(address);
    expect(answer.ok(), address).toBe(true);
    expect(answer.headers()['content-type'], address).toMatch(/text\/(markdown|plain); charset=utf-8/);
    expect(await answer.text()).toContain(words);
  }
  expect((await request.get('/docs/nope.md')).status()).toBe(404);
});

test('documentation : une demande essayée depuis la page répond', async ({ page, request }) => {
  await page.goto('/docs/geofencing');
  await expect(page.locator('#geofence')).toContainText('"inside"');
  await page.goto('/fr/docs/geocoding');
  const address = await page.locator('#geocode').getByRole('link', { name: 'Essayer sur le service' }).getAttribute('href');
  expect((await request.get(address!)).ok()).toBe(true);
});

test('documentation : chaque page tient dans la largeur', async ({ page }) => {
  for (const [width, path] of [[360, '/docs'], [360, '/fr/docs/route-optimization'], [768, '/docs/places'], [1024, '/docs/flutter'], [360, '/docs/kotlin'], [360, '/fr/docs/sdks'], [1280, '/docs/places'], [1920, '/fr/docs']] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path}, ${width} px`).toBeLessThanOrEqual(0);
  }
});
