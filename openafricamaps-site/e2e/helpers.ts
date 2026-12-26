import { appendFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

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
  await page.goto(`${app}#${path}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return errors;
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
