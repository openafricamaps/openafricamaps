import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { setup } from './setup.js';

await migrate(config().DATABASE_URL);
const app = setup(await NestFactory.create<NestExpressApplication>(AppModule));
await app.listen(config().PORT);
console.log(`API OAM-Delivery : http://localhost:${config().PORT}`);
