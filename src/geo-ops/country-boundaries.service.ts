import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Pool } from 'pg';
import { createPgPool, LOCAL_DATABASE_URL } from '../prisma/pg-pool.factory';
import { importCodAb } from './boundaries/cod-ab.import';
import { countAreas, loadCountry } from './boundaries/country-rows';
import { ensureIso3 } from './boundaries/country-iso3';

type Log = (msg: string) => Promise<void>;

/**
 * Limites administratives officielles — COD-AB d'OCHA, et RIEN D'AUTRE.
 * Renseigne aussi `Country.bbox`, `boundary` et `centroid`.
 *
 * Plus de repli OpenStreetMap : OSM accuse plusieurs réformes de retard
 * (49 cercles au Mali, contre 160 chez COD-AB). COD-AB indisponible = import
 * en échec, avec un message qui le dit — jamais un découpage faux.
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
  ): Promise<{ success: boolean; adminAreasCount: number; message: string }> {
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

      const iso3 = await ensureIso3(client, country, log);
      if (!iso3) {
        throw new Error(
          `Code ISO3 inconnu pour ${country.name} (${country.code}) : impossible de chercher son découpage COD-AB.`,
        );
      }
      const imported = await importCodAb(
        client,
        country,
        iso3,
        options?.maxLevel ?? 4,
        log,
        this.logger,
      );
      if (imported === null) {
        throw new Error(
          `COD-AB indisponible ou vide pour ${country.name} (${iso3}) : aucune limite importée. ` +
            'Réessayez plus tard — OpenAfricaMaps ne prend jamais le découpage administratif dans OpenStreetMap.',
        );
      }
      return {
        success: true,
        adminAreasCount: imported,
        message: `${imported} zone(s) administrative(s) et emprise configurées avec succès.`,
      };
    } finally {
      client.release();
    }
  }
}
