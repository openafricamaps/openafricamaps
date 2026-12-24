import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveGeoBatch } from '../../sync/places/place-geo-batch';
import {
  buildingSourceOf,
  readBuildings,
  type BuildingRecord,
  type BuildingSource,
} from './building-records';

const BATCH_SIZE = 1000;
const PROGRESS_EVERY = 100_000;

export interface BuildingImportResult {
  source: BuildingSource;
  processed: number;
  /** Inserted or updated. */
  written: number;
  /**
   * In a neighbouring country (the published files are cut by grid cell), or
   * flattened to a line, hence without a surface.
   */
  outside: number;
  /** Without an id or a usable polygon. */
  invalid: number;
  /** Buildings of earlier imports deleted by `replace`. */
  removed: number;
}

/**
 * Imports building footprints (Google Open Buildings or Overture Buildings)
 * of one country. Never part of a country import: the operator asks for it.
 *
 * A country is often split across several files, so an import ADDS to what is
 * there, and running the same file twice changes nothing. `replace` starts
 * over: buildings this run did not write are deleted, once the file has been
 * read to the end.
 *
 * A country holds one source at a time. Overture already includes Google's
 * buildings: both together would draw every house twice.
 */
@Injectable()
export class BuildingImportService {
  private readonly logger = new Logger(BuildingImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async importFile(
    countryCode: string,
    path: string,
    options: { replace?: boolean } = {},
  ): Promise<BuildingImportResult> {
    const source = buildingSourceOf(path);
    const country = await this.findCountry(countryCode);
    if (!options.replace) await this.refuseMixedSources(country, source);

    const startedAt = new Date();
    const result: BuildingImportResult = {
      source,
      processed: 0,
      written: 0,
      outside: 0,
      invalid: 0,
      removed: 0,
    };

    let batch: BuildingRecord[] = [];
    const flush = async () => {
      const written = await this.writeBatch(
        country.id,
        source,
        batch,
        startedAt,
      );
      result.written += written;
      result.outside += batch.length - written;
      batch = [];
    };

    for await (const building of readBuildings(path, source)) {
      result.processed += 1;
      if (result.processed % PROGRESS_EVERY === 0) {
        this.logger.log(
          `${result.processed} buildings read, ${result.written} written…`,
        );
      }
      if (!building) result.invalid += 1;
      else if (!country.mayContain(building)) result.outside += 1;
      else if (batch.push(building) >= BATCH_SIZE) await flush();
    }
    if (batch.length > 0) await flush();

    if (result.written === 0) {
      throw new Error(
        `No building of ${country.code} found in "${path}" (${result.processed} read, ${result.outside} outside the country, ${result.invalid} invalid). Nothing was changed.`,
      );
    }
    if (options.replace) {
      result.removed = await this.prisma.$executeRaw`
        DELETE FROM buildings
         WHERE "countryId" = ${country.id} AND "syncedAt" < ${startedAt}
      `;
    }
    // The planner needs statistics as soon as the first query comes in.
    await this.prisma.$executeRaw`ANALYZE buildings`;
    return result;
  }

  private async findCountry(countryCode: string) {
    const code = countryCode.trim().toUpperCase();
    const [country] = await this.prisma.$queryRaw<
      Array<{
        id: string;
        west: number | null;
        south: number | null;
        east: number | null;
        north: number | null;
      }>
    >`
      SELECT id,
             ST_XMin(boundary) AS west, ST_YMin(boundary) AS south,
             ST_XMax(boundary) AS east, ST_YMax(boundary) AS north
        FROM countries
       WHERE code = ${code}
    `;
    if (!country) throw new Error(`Country ${code} is not installed.`);
    const { west, south, east, north } = country;
    if (west === null || south === null || east === null || north === null) {
      throw new Error(
        `Country ${code} has no boundary yet: run \`oam import ${code.toLowerCase()}\` first.`,
      );
    }
    return {
      id: country.id,
      code,
      /** Cheap test that spares the database most of a continental file. */
      mayContain: ({ longitude, latitude }: BuildingRecord) =>
        longitude >= west &&
        longitude <= east &&
        latitude >= south &&
        latitude <= north,
    };
  }

  private async refuseMixedSources(
    country: { id: string; code: string },
    source: BuildingSource,
  ): Promise<void> {
    const [other] = await this.prisma.$queryRaw<Array<{ source: string }>>`
      SELECT source FROM buildings
       WHERE "countryId" = ${country.id} AND source <> ${source}
       LIMIT 1
    `;
    if (other) {
      throw new Error(
        `${country.code} already has buildings from ${other.source}. Add --replace to switch to ${source}.`,
      );
    }
  }

  /** Returns how many buildings of the batch lie in the country. */
  private async writeBatch(
    countryId: string,
    source: BuildingSource,
    batch: BuildingRecord[],
    syncedAt: Date,
  ): Promise<number> {
    // The same id twice in one statement would make the upsert fail.
    const buildings = [...new Map(batch.map((b) => [b.id, b])).values()];
    const geo = await resolveGeoBatch(this.prisma, buildings, countryId);

    const written = await this.prisma.$executeRaw`
      INSERT INTO buildings (
        id, source, geom, centroid, "areaM2", confidence,
        "countryId", "localityId", "syncedAt"
      )
      SELECT b.id, ${source}, g.geom, ST_Centroid(g.geom)::geography,
             ST_Area(g.geom::geography), b.confidence,
             c.id, b.locality_id, ${syncedAt}::timestamp(3)
        FROM unnest(
               ${buildings.map((b) => b.id)}::text[],
               ${buildings.map((b) => b.wkt)}::text[],
               ${buildings.map((b) => b.confidence)}::float8[],
               ${geo.map((g) => g.adminAreaId)}::text[],
               ${geo.map((g) => g.localityId)}::text[]
             ) AS b(id, wkt, confidence, area_id, locality_id)
       CROSS JOIN LATERAL (
         SELECT ST_Multi(ST_CollectionExtract(
                  ST_MakeValid(ST_GeomFromText(b.wkt, 4326)), 3)) AS geom
         OFFSET 0
       ) g
        JOIN countries c ON c.id = ${countryId}
       WHERE NOT ST_IsEmpty(g.geom)
         AND (b.area_id IS NOT NULL
              OR ST_Covers(c.boundary, ST_Centroid(g.geom)))
      ON CONFLICT (id) DO UPDATE SET
        source = EXCLUDED.source,
        geom = EXCLUDED.geom,
        centroid = EXCLUDED.centroid,
        "areaM2" = EXCLUDED."areaM2",
        confidence = EXCLUDED.confidence,
        "countryId" = EXCLUDED."countryId",
        "localityId" = EXCLUDED."localityId",
        "syncedAt" = EXCLUDED."syncedAt"
    `;
    // A repeated id is one building, not one outside the country.
    return written + (batch.length - buildings.length);
  }
}
