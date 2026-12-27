import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import type pg from 'pg';
import { config } from '../config.js';
import { openDatabase } from './client.js';

/** `@Inject(DB) db: Database` */
export const DB = Symbol('DB');
const POOL = Symbol('POOL');
const CONNECTION = Symbol('CONNECTION');

@Global()
@Module({
  providers: [
    { provide: CONNECTION, useFactory: () => openDatabase(config().DATABASE_URL) },
    {
      provide: DB,
      useFactory: (connection: ReturnType<typeof openDatabase>) => connection.db,
      inject: [CONNECTION],
    },
    {
      provide: POOL,
      useFactory: (connection: ReturnType<typeof openDatabase>) => connection.pool,
      inject: [CONNECTION],
    },
  ],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
