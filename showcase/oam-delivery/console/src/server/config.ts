import 'server-only';
import { z } from 'zod';

const address = z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, ''));

const schema = z.object({
  API_URL: address,
  API_PUBLIC_URL: address,
  OAM_PUBLIC_URL: address,
  OAM_PUBLIC_KEY: z.string().trim().default(''),
  COOKIE_SECURE: z.stringbool().default(true),
});

let known: z.infer<typeof schema> | undefined;

/** Lue à la première demande : `next build` n'a pas besoin des adresses. */
export function config() {
  if (known) return known;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Configuration de la console incomplète (${names}). Voir console/.env.example.`);
  }
  return (known = result.data);
}

/** Ce que le navigateur a le droit de connaître. */
export const publicSettings = () => ({
  api: config().API_PUBLIC_URL,
  oam: { url: config().OAM_PUBLIC_URL, key: config().OAM_PUBLIC_KEY },
});
