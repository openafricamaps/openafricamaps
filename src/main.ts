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
} from './bootstrap/http-config';
import { setupSwagger } from './bootstrap/swagger';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureProxy(app);
  // On SIGTERM, `onModuleDestroy` hooks close connections cleanly.
  app.enableShutdownHooks();

  app.use(
    helmet({
      // Map assets (fonts, sprites, tiles) are loaded cross-origin by MapLibre.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(compression());

  configureCors(app);
  configureHttp(app);
  serveMapAssets(app);
  setupSwagger(app);

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`OpenAfricaMaps API listening on http://localhost:${port}/v1`);
  logger.log(`OpenAPI documentation: http://localhost:${port}/v1/docs`);
}
void bootstrap();
