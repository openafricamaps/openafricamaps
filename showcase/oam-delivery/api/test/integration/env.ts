import 'reflect-metadata';
import { ensureDatabase, testDatabaseUrl } from './database.js';

const url = testDatabaseUrl(process.env.VITEST_POOL_ID ?? '1');
await ensureDatabase(url);

/** Une base à part, et des délais courts. L'environnement passe avant `.env`. */
Object.assign(process.env, {
  DATABASE_URL: url,
  JWT_SECRET: 'un secret de test, qui ne sert nulle part ailleurs',
  OAM_URL: process.env.OAM_URL ?? 'http://localhost:3005/v1',
  RATE_LIMIT_FACTOR: '1000',
  OFFER_SECONDS: '3',
  OFFERS_PER_WAVE: '2',
  SEARCH_SECONDS: '7',
  SHOP_ANSWER_SECONDS: '3',
  NO_SHOW_SECONDS: '1',
});
