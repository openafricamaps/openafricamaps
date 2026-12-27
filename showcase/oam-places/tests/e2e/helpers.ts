import { expect, test as base, type Page } from '@playwright/test';

const RELAY = `http://localhost:${Number(process.env.E2E_PORT ?? 4110) + 1}`;

/** Coupe ou rétablit OpenAfricaMaps pour le serveur du guide. */
export const service = {
  cut: () => fetch(`${RELAY}/__couper`),
  // Le guide attend 4 s après un échec avant de rappeler le service.
  restore: async () => {
    await fetch(`${RELAY}/__retablir`);
    await new Promise((resolve) => setTimeout(resolve, 4_200));
  },
};

export type Demo = 'awa' | 'moussa' | 'moderation' | 'administration';

export async function signIn(page: Page, who: Demo) {
  await page.context().clearCookies();
  const { origin } = new URL(test.info().project.use.baseURL!);
  const answer = await page.request.post('/api/auth/sign-in/email', {
    data: { email: `${who}@demo.test`, password: 'guide-de-demo' },
    headers: { origin },
  });
  expect(answer.ok()).toBe(true);
}

/**
 * Chaque parcours échoue si la page écrit une erreur : script bloqué par la
 * politique de sécurité, exception, écart entre serveur et navigateur.
 */
export const test = base.extend<{ allowErrors: RegExp[]; quiet: void }>({
  allowErrors: [[], { option: true }],
  quiet: [
    async ({ page, allowErrors }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use();
      expect(errors.filter((text) => !allowErrors.some((allowed) => allowed.test(text)))).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Nombre de points d'une couleur sur la carte, telle qu'elle est affichée. */
export async function mapPixels(page: Page, color: [number, number, number]): Promise<number> {
  const shot = await page.locator('.maplibregl-canvas').screenshot();
  return page.evaluate(
    async ({ data, color: [r, g, b] }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      canvas.drawImage(image, 0, 0);
      const { data: pixels } = canvas.getImageData(0, 0, image.width, image.height);
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const far = Math.max(Math.abs(pixels[i]! - r), Math.abs(pixels[i + 1]! - g), Math.abs(pixels[i + 2]! - b));
        if (far < 10) count += 1;
      }
      return count;
    },
    { data: shot.toString('base64'), color },
  );
}

/** La carte est dessinée quand ses boutons de zoom paraissent. */
export const mapReady = (page: Page) => expect(page.getByRole('button', { name: 'Rapprocher' })).toBeVisible({ timeout: 20_000 });

/** Le message affiché. Son texte est aussi, un instant, dans l'annonce faite aux lecteurs d'écran. */
export const toast = (page: Page, text: string) => page.locator('[data-slot="toast-title"]', { hasText: text });

export const results = (page: Page) => page.getByRole('region', { name: 'Résultats', exact: true });
export const rows = (page: Page) => results(page).getByRole('listitem').filter({ has: page.locator('button[aria-expanded]') });
