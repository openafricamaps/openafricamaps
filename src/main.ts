import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { configureCors } from './bootstrap/cors';
import {
  configureHttp,
  configureProxy,
  serveMapAssets,
  servePlayground,
} from './bootstrap/http-config';
import { setupSwagger } from './bootstrap/swagger';
import { JsonLoggerService } from './observability/json-logger.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const useJsonLogs = process.env.LOG_FORMAT?.trim().toLowerCase() === 'json';
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    useJsonLogs ? { logger: new JsonLoggerService() } : undefined,
  );
  configureProxy(app);
  // On SIGTERM, `onModuleDestroy` hooks close connections cleanly.
  app.enableShutdownHooks();

  app.use(
    helmet({
      // Map assets (fonts, sprites, tiles) are loaded cross-origin by MapLibre.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
          workerSrc: ["'self'", 'blob:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", '*'],
        },
      },
    }),
  );
  app.use(compression());

  configureCors(app);
  configureHttp(app);
  serveMapAssets(app);
  servePlayground(app);
  setupSwagger(app);

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`OpenAfricaMaps API listening on http://localhost:${port}/v1`);
  logger.log(`OpenAPI documentation: http://localhost:${port}/v1/docs`);
  logger.log(`Interactive Playground: http://localhost:${port}/playground`);
}
void bootstrap();
