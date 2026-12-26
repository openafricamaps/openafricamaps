import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Pool } from 'pg';
import { createPgPool, LOCAL_DATABASE_URL } from '../prisma/pg-pool.factory';
import type { BoundarySource } from './boundaries/boundary-sql.util';
import { importCodAb } from './boundaries/cod-ab.import';
import { ensureIso3 } from './boundaries/country-iso3';
import { countAreas, loadCountry } from './boundaries/country-rows';
import { importGeoBoundaries } from './boundaries/geoboundaries.import';
import { importOsmBoundaries } from './boundaries/osm-boundaries.import';

type Log = (msg: string) => Promise<void>;

export interface BoundaryImportOutcome {
  success: boolean;
  adminAreasCount: number;
  message: string;
  source?: BoundarySource | null;
  /** True when neither COD-AB nor geoBoundaries had data and OSM staging should supply them. */
  deferredToOsm?: boolean;
}

/**
 * Imports official administrative boundaries via a pan-African cascade:
 *   1. OCHA COD-AB (most granular, P-codes)
 *   2. geoBoundaries gbOpen (covers all 54 African countries)
 *   3. OSM staging (`boundary=administrative`, invoked right after osm2pgsql)
 *
 * OSM comes last because it is far less complete: for Mali it has 49 cercles,
 * COD-AB has all 160.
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

  async importBoundariesForCountry(
    countryId: string,
    options?: {
      force?: boolean;
      maxLevel?: number;
      onProgress?: (msg: string) => Promise<void> | void;
    },
  ): Promise<BoundaryImportOutcome> {
    const client = await this.getPool().connect();
    const log: Log = async (msg) => {
      this.logger.log(`[CountryBoundaries] ${msg}`);
      if (options?.onProgress) await options.onProgress(msg);
    };

    try {
      const country = await loadCountry(client, countryId);
      if (!options?.force && country.has_bbox) {
        const existing = await countAreas(client, country.id);
        if (existing > 0) {
          await log(
            `Limites administratives déjà présentes (${existing} zones, bbox active).`,
          );
          return {
            success: true,
            adminAreasCount: existing,
            message: `${existing} zones administratives déjà en place.`,
          };
        }
      }

      const maxLevel = options?.maxLevel ?? 4;
      const iso3 = await ensureIso3(client, country, log);
      if (iso3) {
        const codCount = await importCodAb(
          client,
          country,
          iso3,
          maxLevel,
          log,
          this.logger,
        );
        if (codCount !== null) {
          return {
            success: true,
            adminAreasCount: codCount,
            source: 'COD-AB',
            message: `${codCount} administrative area(s) imported from COD-AB.`,
          };
        }

        const gbCount = await importGeoBoundaries(
          client,
          country,
          iso3,
          maxLevel,
          log,
          this.logger,
        );
        if (gbCount !== null) {
          return {
            success: true,
            adminAreasCount: gbCount,
            source: 'geoBoundaries',
            message: `${gbCount} administrative area(s) imported from geoBoundaries.`,
          };
        }
      }

      await log(
        `Neither COD-AB nor geoBoundaries returned sub-national boundaries for ${country.name}; will extract from OSM staging.`,
      );
      return {
        success: false,
        adminAreasCount: 0,
        source: null,
        deferredToOsm: true,
        message:
          'Deferred to OSM administrative boundaries after staging load.',
      };
    } finally {
      client.release();
    }
  }

  /** Extracts administrative boundaries from `osm_staging` after `loadIntoStaging`. */
  async importOsmBoundariesFromStaging(
    countryId: string,
    options?: {
      maxLevel?: number;
      onProgress?: (msg: string) => Promise<void> | void;
    },
  ): Promise<BoundaryImportOutcome> {
    const client = await this.getPool().connect();
    const log: Log = async (msg) => {
      this.logger.log(`[CountryBoundaries] ${msg}`);
      if (options?.onProgress) await options.onProgress(msg);
    };
    try {
      const country = await loadCountry(client, countryId);
      const count = await importOsmBoundaries(
        client,
        country,
        options?.maxLevel ?? 3,
        log,
      );
      return {
        success: true,
        adminAreasCount: count,
        source: 'OSM',
        message: `${count} administrative area(s) extracted from OpenStreetMap.`,
      };
    } finally {
      client.release();
    }
  }
}
