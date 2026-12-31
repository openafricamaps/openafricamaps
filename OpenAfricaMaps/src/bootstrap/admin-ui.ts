import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  static as serveStatic,
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import helmet from 'helmet';

/** Where `pnpm build:admin` and the Docker image put the pages. */
export const ADMIN_UI_DIR = join(process.cwd(), 'admin', 'dist');

export function isAdminUiEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return !['false', '0', 'off'].includes(
    env.OAM_ADMIN_UI?.trim().toLowerCase() ?? '',
  );
}

/**
 * The administration pages, at `/admin`. They hold no data and no secret: they
 * call `/v1/admin` with the token the operator types. `OAM_ADMIN_UI=false`
 * closes them. Returns whether they are served.
 */
export function serveAdminUi(
  app: NestExpressApplication,
  dir = ADMIN_UI_DIR,
): boolean {
  if (!isAdminUiEnabled()) return false;
  const index = join(dir, 'index.html');
  if (!existsSync(index)) {
    new Logger('AdminUi').warn(
      'The administration pages are not built: run "pnpm build:admin".',
    );
    return false;
  }

  const router = Router();
  router.use(
    helmet.contentSecurityPolicy({
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        // The map draws in a worker.
        workerSrc: ["'self'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    }),
  );
  // The names of these files hold a digest of their content.
  router.use(
    '/assets',
    serveStatic(join(dir, 'assets'), {
      index: false,
      immutable: true,
      maxAge: '1y',
      fallthrough: false,
    }),
  );
  router.use(serveStatic(dir, { index: false, redirect: false }));
  // Every screen has its own address, and only one page draws them all.
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(index);
  });
  app.use('/admin', router);
  return true;
}
