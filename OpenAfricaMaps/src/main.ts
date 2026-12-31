import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { serveAdminUi } from './bootstrap/admin-ui';
import { configureAdminCors, configureCors } from './bootstrap/cors';
import {
  configureHttp,
  configureProxy,
  serveMapAssets,
} from './bootstrap/http-config';
import { isSwaggerEnabled, setupSwagger } from './bootstrap/swagger';
import { JsonLoggerService } from './observability/json-logger.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const useJsonLogs = process.env.LOG_FORMAT?.trim().toLowerCase() === 'json';
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    useJsonLogs ? { logger: new JsonLoggerService() } : undefined,
  );
  configureProxy(app);
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: false });
  // On SIGTERM, `onModuleDestroy` hooks close connections cleanly.
  app.enableShutdownHooks();

  app.use(
    helmet({
      // Map assets (fonts, sprites, tiles) are loaded cross-origin by MapLibre.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
    }),
  );

  // Allow inline CSS (no scripts) on the self-hosted /legal attribution page.
  app.use(
    '/legal',
    helmet.contentSecurityPolicy({
      directives: {
        defaultSrc: ["'none'"],
        styleSrc: ["'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    }),
  );

  // Relax CSP exclusively for Swagger UI assets when documentation is enabled.
  if (isSwaggerEnabled()) {
    app.use(
      '/v1/docs',
      helmet.contentSecurityPolicy({
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      }),
    );
  }

  app.use(compression());

  configureAdminCors(app);
  configureCors(app);
  configureHttp(app);
  serveMapAssets(app);
  const adminMounted = serveAdminUi(app);
  const swaggerMounted = setupSwagger(app);

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`OpenAfricaMaps API listening on http://localhost:${port}/v1`);
  if (adminMounted) {
    logger.log(`Administration: http://localhost:${port}/admin`);
  }
  if (swaggerMounted) {
    logger.log(`OpenAPI documentation: http://localhost:${port}/v1/docs`);
  }
}
void bootstrap();
