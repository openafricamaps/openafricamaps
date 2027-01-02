import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Pool } from 'pg';
import { createPgPool, LOCAL_DATABASE_URL } from '../prisma/pg-pool.factory';
import { writeAdminAreas } from './boundaries/admin-areas.import';
import { loadBoundaries } from './boundaries/boundary-store';
import { countAreas, loadCountry } from './boundaries/country-rows';

/**
 * Imports the administrative boundaries of a country from one file: ours, or
 * the one that the operator gave (see `boundary-store.ts`).
 */
@Injectable()
export class CountryBoundariesService implements OnModuleDestroy {
  private readonly logger = new Logger(CountryBoundariesService.name);
  private pool: Pool | null = null;

  private getPool(): Pool {
    this.pool ??= createPgPool(process.env.DATABASE_URL ?? LOCAL_DATABASE_URL, {
      max: 2,
      connectionTimeoutMillis: 30000,
    });
    return this.pool;
  }

  async onModuleDestroy() {
    await this.pool?.end();
    this.pool = null;
  }

  /**
   * Gives a sentence with what was done. The areas already there are kept,
   * unless `force` asks to read the file again.
   */
  async importBoundariesForCountry(
    countryId: string,
    options?: {
      force?: boolean;
      onProgress?: (message: string) => Promise<void> | void;
    },
  ): Promise<string> {
    const log = (message: string) => {
      this.logger.log(message);
      void options?.onProgress?.(message);
    };
    const client = await this.getPool().connect();
    try {
      const country = await loadCountry(client, countryId);
      if (!options?.force && country.has_bbox) {
        const existing = await countAreas(client, country.id);
        if (existing > 0) return `${existing} area(s) already there`;
      }

      const boundaries = await loadBoundaries(country.code, log);
      const count = await writeAdminAreas(client, country, boundaries);
      const { attribution } = boundaries.about;
      return `${count} area(s) imported${attribution ? `. Source: ${attribution}` : ''}`;
    } finally {
      client.release();
    }
  }
}
