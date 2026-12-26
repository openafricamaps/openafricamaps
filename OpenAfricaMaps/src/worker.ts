import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

/**
 * Entry point of the import worker (`node dist/worker.js`).
 *
 * Runs the import jobs (GeoJobRunner) and the OSM update scheduler
 * (UpdateCheckService). The API container sets GEO_WORKER_ENABLED=false so
 * that only this process runs the heavy tools.
 */
async function bootstrap() {
  process.env.GEO_WORKER_ENABLED = 'true';
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['log', 'warn', 'error'],
  });
  app.enableShutdownHooks();
  new Logger('Worker').log('OpenAfricaMaps worker running.');
}
void bootstrap();
