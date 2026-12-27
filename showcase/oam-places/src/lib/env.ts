import 'server-only';
import { z } from 'zod';

const blank = z.literal('').transform(() => undefined);
const optional = z.union([blank, z.string()]).optional();
const url = z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, ''));

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_URL: url,
  BETTER_AUTH_SECRET: z.string().min(32, 'au moins 32 caractères : openssl rand -base64 32'),
  OAM_URL: url,
  OAM_PUBLIC_URL: z.union([blank, url]).optional(),
  OAM_API_KEY: optional,
  OAM_PUBLIC_KEY: optional,
  CITY_NAME: z.string().default('Bamako'),
  CITY_COUNTRY: z.string().length(2).toLowerCase().default('ml'),
  CITY_CENTER: z
    .string()
    .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/, 'attendu : latitude,longitude')
    .default('12.6392,-8.0028'),
  CITY_RADIUS_METERS: z.coerce.number().int().min(1000).max(50_000).default(15_000),
  CITY_TIMEZONE: z.string().default('Africa/Bamako'),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Lue au premier appel, pour que `next build` n'ait besoin d'aucune variable. */
export function env(): Env {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join('.')} : ${i.message}`);
    throw new Error(`Configuration incorrecte, voir .env.example\n${problems.join('\n')}`);
  }
  cached = result.data;
  return cached;
}

export function city() {
  const { CITY_NAME, CITY_COUNTRY, CITY_CENTER, CITY_RADIUS_METERS, CITY_TIMEZONE } = env();
  const [latitude, longitude] = CITY_CENTER.split(',').map(Number) as [number, number];
  return {
    name: CITY_NAME,
    country: CITY_COUNTRY,
    center: { latitude, longitude },
    radiusMeters: CITY_RADIUS_METERS,
    timeZone: CITY_TIMEZONE,
  };
}
