import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * CORS for the whole API.
 *
 * No route relies on cookies: the public API uses API keys and the admin API
 * a bearer token, so browsers cannot ride an ambient session. CORS is
 * therefore open by default, so that web apps on any domain can call the
 * API. `CORS_ORIGIN` (comma-separated) restricts it to listed origins;
 * `*` or empty keeps it open.
 */
export function configureCors(app: NestExpressApplication): void {
  const origins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '' && origin !== '*');

  app.enableCors({
    origin: origins.length > 0 ? origins : true,
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-API-Key',
      'X-Admin-Token',
      'Accept',
      'X-Requested-With',
      'X-Request-Id',
    ],
    exposedHeaders: [
      'X-Request-Id',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'Retry-After',
    ],
    maxAge: 86_400,
  });
}
