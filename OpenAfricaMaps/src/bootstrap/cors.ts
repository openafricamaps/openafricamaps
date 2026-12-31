import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('CORS');

/**
 * CORS for the public API.
 *
 * No route relies on cookies: the public API uses API keys and the admin API
 * a bearer token, so browsers cannot ride an ambient session. CORS is
 * therefore open by default on public routes, so web apps on any domain can
 * call the API. `CORS_ORIGIN` (comma-separated) restricts it to listed origins;
 * `*` or empty keeps it open.
 *
 * Admin routes (`/v1/admin/*`) are NOT exposed cross-origin by default: set
 * `ADMIN_CORS_ORIGIN` (comma-separated origins) to allow an admin frontend.
 */
export function configureCors(app: NestExpressApplication): void {
  const origins = parseOrigins(process.env.CORS_ORIGIN);

  if (
    origins.length === 0 &&
    process.env.NODE_ENV?.trim().toLowerCase() === 'production'
  ) {
    logger.warn(
      'CORS_ORIGIN is open (*) in production. Set CORS_ORIGIN to restrict allowed browser origins.',
    );
  }

  app.enableCors({
    origin: origins.length > 0 ? origins : true,
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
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

/**
 * Restricts cross-origin browser requests to `/v1/admin/*` to the explicit
 * `ADMIN_CORS_ORIGIN` allowlist (default: none — cross-origin admin requests
 * are rejected when an `Origin` header is present).
 */
export function configureAdminCors(app: NestExpressApplication): void {
  const allowedAdminOrigins = new Set(
    parseOrigins(process.env.ADMIN_CORS_ORIGIN),
  );
  app.use('/v1/admin', (req: Request, res: Response, next: NextFunction) => {
    const origin =
      typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    // The administration served by this API itself (`/admin`).
    if (!origin || isSameHost(origin, req.headers.host)) return next();
    if (!allowedAdminOrigins.has(origin)) {
      res.removeHeader('Access-Control-Allow-Origin');
      if (req.method === 'OPTIONS') {
        res.status(403).end();
        return;
      }
      res.status(403).json({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Cross-origin admin access is not allowed for this origin.',
      });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    next();
  });
}

function isSameHost(origin: string, host: string | undefined): boolean {
  try {
    return Boolean(host) && new URL(origin).host === host?.toLowerCase();
  } catch {
    return false;
  }
}

function parseOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '' && origin !== '*');
}
