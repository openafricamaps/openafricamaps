import { Inject, Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { sql } from 'drizzle-orm';
import type { Database } from './db/client.js';
import { DB } from './db/db.module.js';
import { PositionsService } from './couriers/positions.service.js';

/** Chaque nuit, ce qui ne sert plus est effacé. */
@Injectable()
export class CleanupService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly positions: PositionsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async run(): Promise<void> {
    await this.positions.forget();
    await this.db.execute(sql`delete from quotes where expires_at < now() - interval '1 day'`);
    await this.db.execute(sql`delete from refresh_tokens where expires_at < now()`);
  }
}
