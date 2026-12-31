import { appendFileSync } from 'node:fs';
import { expect, test as base, type Page } from '@playwright/test';

/** The voice of the guidance is never heard during the tests: what it says is kept in `window.spoken`. */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.addInitScript(() => {
      const spoken: string[] = [];
      const voice = { cancel: () => undefined, speak: (words: SpeechSynthesisUtterance) => spoken.push(words.text), getVoices: () => [] };
      Object.defineProperty(window, 'speechSynthesis', { value: voice });
      Object.assign(window, { spoken });
    });
    await provide(context);
  },
});

/** Opens a screen, in French unless told otherwise, and fails on any error the page reports. */
export async function open(page: Page, path: string, app = '/fr/carte'): Promise<string[]> {
  const errors: string[] = [];
  if (process.env.E2E_CALLS) {
    page.on('request', (request) => appendFileSync(process.env.E2E_CALLS!, `${request.method()} ${request.url()}\n`));
  }
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`${app}${path}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return errors;
}

/** The answer of the service, as if its operator had changed these settings. */
export async function serve(page: Page, change: { features?: Record<string, boolean>; modes?: string[] }): Promise<void> {
  await page.route('**/v1/capabilities', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body.data.features, change.features);
    if (change.modes) body.data.modes = change.modes;
    await route.fulfill({ response, json: body });
  });
}

/** Clicks the map, `x` and `y` from 0 to 1. */
export async function tapMap(page: Page, x = 0.5, y = 0.5): Promise<void> {
  const map = page.locator('.map');
  await expect(map.locator('canvas')).toBeVisible();
  const box = (await map.boundingBox())!;
  await page.waitForTimeout(1200);
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
}

export async function pick(page: Page, field: string, text: string): Promise<void> {
  await page.getByRole('combobox', { name: field, exact: true }).fill(text);
  await page.getByRole('option').first().click();
}

export async function shot(page: Page, name: string): Promise<void> {
  if (!process.env.E2E_SHOTS) return;
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
}
