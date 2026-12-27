import 'reflect-metadata';
import { TEST_DATABASE_URL } from './database.js';

/** Une base à part, et des délais courts. L'environnement passe avant `.env`. */
Object.assign(process.env, {
  DATABASE_URL: TEST_DATABASE_URL,
  JWT_SECRET: 'un secret de test, qui ne sert nulle part ailleurs',
  OAM_URL: process.env.OAM_URL ?? 'http://localhost:3005/v1',
  RATE_LIMIT_FACTOR: '1000',
  OFFER_SECONDS: '4',
  SEARCH_SECONDS: '6',
  NO_SHOW_SECONDS: '1',
});
