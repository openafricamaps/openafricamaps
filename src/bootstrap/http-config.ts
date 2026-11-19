import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'express';
import { join } from 'path';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';

/**
 * Behind a reverse proxy, `req.ip` is the proxy's address and every client
 * would share one rate-limit counter. `TRUST_PROXY` sets Express's
 * `trust proxy`: a hop count (`1`, `2`…), `true` (the whole X-Forwarded-For
 * chain, which clients can forge) or unset (no proxy).
 */
export function configureProxy(app: NestExpressApplication): void {
  const raw = process.env.TRUST_PROXY?.trim().toLowerCase();
  if (!raw || raw === 'false') return;
  const hops = Number(raw);
  app.set('trust proxy', Number.isInteger(hops) ? hops : raw === 'true');
}

/** Global error filter, validation and the `/v1` prefix. */
export function configureHttp(app: NestExpressApplication): void {
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  // `/health`, `/metrics` and `/playground` stay outside `/v1`.
  app.setGlobalPrefix('v1', {
    exclude: [
      'health',
      'health/*path',
      'metrics',
      'playground',
      'playground/*path',
    ],
  });
}

/**
 * Map fonts under `/static/maps/` (outside the prefix, no key):
 * the style's `glyphs`. Self-hosted so a map keeps its labels
 * when a third-party CDN or the network is down.
 */
export function serveMapAssets(app: NestExpressApplication): void {
  app.useStaticAssets(join(process.cwd(), 'assets', 'maps'), {
    prefix: '/static/maps/',
    maxAge: '30d',
  });
}

/**
 * Interactive API explorer at `/playground` (opt out via OAM_PLAYGROUND_ENABLED=false).
 */
export function servePlayground(app: NestExpressApplication): void {
  if (process.env.OAM_PLAYGROUND_ENABLED?.trim().toLowerCase() === 'false') {
    return;
  }
  const dir = join(process.cwd(), 'assets', 'playground');
  app.useStaticAssets(dir, { prefix: '/playground/', maxAge: '1h' });
  app.getHttpAdapter().get('/playground', (_req, res: Response) => {
    res.sendFile(join(dir, 'index.html'));
  });
}
