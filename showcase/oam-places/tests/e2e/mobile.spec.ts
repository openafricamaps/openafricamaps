import { expect, mapReady, results, rows, signIn, test } from './helpers';

test('la feuille de résultats se tire et s’ouvre au clavier', async ({ page }) => {
  await page.goto('/carte?rubrique=restaurants');
  await mapReady(page);
  const sheet = results(page);
  await expect(sheet).toHaveAttribute('data-stop', 'half');

  // Les crédits de la carte restent visibles au-dessus de la feuille.
  const credits = page.locator('.oam-attribution-ctrl, .maplibregl-ctrl-attrib').first();
  const top = (await sheet.boundingBox())!.y;
  const box = (await credits.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(top + 1);

  await sheet.getByRole('button', { name: 'Agrandir la liste' }).press('Enter');
  await expect(sheet).toHaveAttribute('data-stop', 'full');
  await sheet.getByRole('button', { name: 'Réduire la liste' }).press('Enter');
  await expect(sheet).toHaveAttribute('data-stop', 'peek');

  const heading = sheet.getByRole('heading', { level: 1 });
  await page.waitForTimeout(600);
  const start = (await heading.boundingBox())!;
  await page.mouse.move(start.x + 40, start.y + 10);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y - 230, { steps: 10 });
  // Le doigt s'arrête avant de lâcher : la feuille reste là où il l'a posée.
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(sheet).toHaveAttribute('data-stop', 'half');
});

test('rien ne déborde à 360 px', async ({ page }) => {
  for (const path of ['/', '/carte?rubrique=sante', '/quartiers', '/a-propos', '/connexion', '/inscription']) {
    await page.goto(path);
    const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(content, path).toBeLessThanOrEqual(screen!);
  }
  await page.goto('/carte?rubrique=sante');
  await page.goto((await rows(page).first().getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true }).getAttribute('href'))!);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
});

test('l’administration ne déborde pas à 360 px', async ({ page }) => {
  await signIn(page, 'administration');
  for (const path of ['/ajouter', '/mes-contributions', '/admin', '/admin/moderation', '/admin/lieux', '/admin/utilisateurs', '/admin/journal']) {
    await page.goto(path);
    const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(content, path).toBeLessThanOrEqual(screen!);
  }
});
