import { expect, test, type Page } from '@playwright/test';

/** Counts the animations and transitions that really last, while something is done. */
async function moving(page: Page, act: () => Promise<void>): Promise<number> {
  await page.evaluate(() => {
    const seen = new Set<Animation>();
    (window as unknown as { seen: Set<Animation> }).seen = seen;
    const until = performance.now() + 1500;
    const look = () => {
      for (const animation of document.getAnimations()) if (Number(animation.effect?.getComputedTiming().duration) > 20) seen.add(animation);
      if (performance.now() < until) requestAnimationFrame(look);
    };
    look();
  });
  await act();
  await page.waitForTimeout(1600);
  return page.evaluate(() => (window as unknown as { seen: Set<Animation> }).seen.size);
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`mouvement : onglet, menu, fenêtre et barre latérale, ${reducedMotion}`, async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion });
    const page = await context.newPage();
    await page.goto('/docs/geofencing');
    await page.waitForLoadState('networkidle');
    const acts: Array<[string, () => Promise<void>]> = [
      ['tab', () => page.locator('#geofence').getByRole('tab', { name: 'Flutter' }).click()],
      ['menu', () => page.getByRole('button', { name: 'Language: English' }).click()],
      ['sidebar', async () => { await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Close the menu' }).click(); }],
      ['dialog', () => page.keyboard.press('Control+k')],
    ];
    for (const [name, act] of acts) {
      const count = await moving(page, act);
      if (reducedMotion === 'reduce') expect(count, name).toBe(0);
      else expect(count, name).toBeGreaterThan(0);
    }
    await context.close();
  });
}
