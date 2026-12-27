import { existsSync } from 'node:fs';
import { z } from 'zod';

const list = z
  .string()
  .transform((value) => value.split(',').map((one) => one.trim()).filter(Boolean));

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'Il faut 32 caractères au moins.'),
  OAM_URL: z.url(),
  OAM_API_KEY: z.string().optional(),
  PORT: z.coerce.number().int().default(4200),
  CORS_ORIGINS: list.default(['http://localhost:4201', 'http://localhost:4202']),
  SERVICE_AREA: z.string().default('bamako'),
  SERVICE_TIME_ZONE: z.string().default('Africa/Bamako'),
  PICKUP_MARGIN_METERS: z.coerce.number().default(5_000),
  DROPOFF_MARGIN_METERS: z.coerce.number().default(15_000),
  TRUST_PROXY: z.coerce.number().int().default(0),
  /** Les tests envoient plus de requêtes qu'une personne. */
  RATE_LIMIT_FACTOR: z.coerce.number().positive().default(1),
  /** Durées de la recherche, raccourcies par les tests. */
  OFFER_SECONDS: z.coerce.number().positive().default(20),
  SEARCH_SECONDS: z.coerce.number().positive().default(90),
  NO_SHOW_SECONDS: z.coerce.number().min(0).default(180),
});

export type Config = z.infer<typeof schema>;

let cached: Config | undefined;

/** Lit `.env` puis l'environnement. Refuse de démarrer si une valeur manque. */
export function config(): Config {
  if (cached) return cached;
  if (existsSync('.env')) process.loadEnvFile('.env');
  const read = schema.safeParse(process.env);
  if (!read.success) {
    const problems = read.error.issues.map((issue) => `  ${issue.path.join('.')} : ${issue.message}`);
    throw new Error(`Configuration incorrecte, voir api/.env.example\n${problems.join('\n')}`);
  }
  cached = read.data;
  return cached;
}
