import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import 'dotenv/config';

import { createPgPoolConfig, LOCAL_DATABASE_URL } from './pg-pool.factory';

/**
 * Client Prisma de l'application (adaptateur `pg`). Infrastructure seulement :
 * les requêtes PostGIS vivent dans les dépôts de chaque domaine
 * (`PlaceSpatialRepository`, `TrafficElementSpatialRepository`…).
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const config = createPgPoolConfig(
      process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
    );
    super({
      adapter: new PrismaPg(config),
      log:
        process.env.PRISMA_LOG_QUERIES === 'true'
          ? ['query', 'info', 'warn', 'error']
          : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Database connected');
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Database disconnected');
  }
}
