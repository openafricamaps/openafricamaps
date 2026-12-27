import 'server-only';
import { z } from 'zod';

const address = z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, ''));

const schema = z.object({
  API_URL: address,
  API_PUBLIC_URL: address,
  OAM_PUBLIC_URL: address,
  OAM_PUBLIC_KEY: z.string().trim().default(''),
  COOKIE_SECURE: z.stringbool().default(true),
  SERVICE_TIME_ZONE: z.string().default('Africa/Bamako'),
});

let read: z.infer<typeof schema> | undefined;

/** Lue à la première demande : `next build` n'a pas besoin des adresses. */
export function config() {
  if (read) return read;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Configuration de la console incomplète (${names}). Voir console/.env.example.`);
  }
  return (read = result.data);
}
