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
  PORT: z.coerce.number().int().default(4300),
  CORS_ORIGINS: list.default(['http://localhost:4301', 'http://localhost:4302']),
  SERVICE_AREA: z.string().default('bamako'),
  SERVICE_TIME_ZONE: z.string().default('Africa/Bamako'),
  /** Tolérance autour de la zone, pour un départ comme pour une arrivée. */
  AREA_MARGIN_METERS: z.coerce.number().default(12_000),
  /** Un livreur plus loin que cela du départ ne voit pas la commande. */
  COURIER_RADIUS_METERS: z.coerce.number().default(10_000),
  TRUST_PROXY: z.coerce.number().int().default(0),
  /** Les tests envoient plus de requêtes qu'une personne. */
  RATE_LIMIT_FACTOR: z.coerce.number().positive().default(1),
  /** Sans réponse du commerce après ce délai, la commande est refusée. */
  SHOP_ANSWER_SECONDS: z.coerce.number().positive().default(600),
  /** Une commande est proposée par vagues, au plus près d'abord. */
  OFFER_SECONDS: z.coerce.number().positive().default(20),
  OFFERS_PER_WAVE: z.coerce.number().int().positive().default(3),
  SEARCH_SECONDS: z.coerce.number().positive().default(900),
  /** Attente à la porte avant de pouvoir dire « personne ». */
  NO_SHOW_SECONDS: z.coerce.number().min(0).default(300),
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
