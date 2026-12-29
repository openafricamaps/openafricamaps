import { expect, rows, test } from './helpers';

test('l’accueil montre la ville, ses quartiers et des lieux ouverts', async ({ page }) => {
  const image = page.waitForResponse((answer) => answer.url().includes('/api/city-map'));
  await page.goto('/');
  const answer = await image;
  expect(answer.status()).toBe(200);
  expect(answer.headers()['content-type']).toBe('image/webp');
  expect((await answer.body()).length).toBeLessThan(300_000);

  await expect(page.getByRole('heading', { name: /Ouvert en ce moment/ })).toBeVisible();

  const pins = page.getByRole('navigation', { name: 'Quartiers de Bamako sur la carte' }).getByRole('link');
  expect(await pins.count()).toBeGreaterThan(4);
  await pins.first().click();
  await expect(page).toHaveURL(/\/carte\?quartier=/);
  await expect(rows(page).first()).toBeVisible();
});

for (const width of [360, 768, 1024, 1280, 1920]) {
  test(`les quartiers de la carte ne se recouvrent pas à ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const pins = page.getByRole('navigation', { name: 'Quartiers de Bamako sur la carte' }).getByRole('link');
    await expect(pins.first()).toBeVisible();
    const boxes = (await Promise.all((await pins.all()).map((pin) => pin.boundingBox()))).filter((box) => !!box);
    expect(boxes.length).toBeGreaterThan(2);
    boxes.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    });
  });
}
