import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { DataLayer, DataMapFilterDto } from '../dto/data-map.dto';
import {
  areaConditions,
  areasTile,
  localityConditions,
  localityPoints,
  missingCount,
  outsideTile,
  placeConditions,
  placePoints,
  pointsTile,
} from './data-map.sql';

type Bounds = [west: number, south: number, east: number, north: number];

interface Total {
  count: number;
  bounds: Bounds | null;
}

export interface DataMapSummary {
  places: {
    /** With every filter. */
    count: number;
    /** With every filter but the category. */
    categories: Array<{
      slug: string | null;
      name: string | null;
      count: number;
    }>;
    /** With every filter but the source. */
    sources: Array<{ source: string; count: number }>;
    /** With every filter but `missing`. */
    missing: {
      category: number;
      address: number;
      phone: number;
      openingHours: number;
    };
    bounds: Bounds | null;
  };
  localities: {
    count: number;
    kinds: Array<{ kind: string; count: number }>;
    bounds: Bounds | null;
  };
  areas: {
    count: number;
    /** `name` is only given when every country uses the same one. */
    levels: Array<{ level: number; name: string | null; count: number }>;
    bounds: Bounds | null;
  };
  /** Named streets of the country, whatever the other filters. */
  streets: number;
}

const boundsOf = (shape: Prisma.Sql) => Prisma.sql`
  CASE WHEN count(${shape}) > 0 THEN ARRAY[
    ST_XMin(ST_Extent(${shape})), ST_YMin(ST_Extent(${shape})),
    ST_XMax(ST_Extent(${shape})), ST_YMax(ST_Extent(${shape}))] END`;

/** What the database holds, for the map of the administration. */
@Injectable()
export class DataMapService {
  constructor(private readonly prisma: PrismaService) {}

  async tile(
    layer: DataLayer,
    filter: DataMapFilterDto,
    z: number,
    x: number,
    y: number,
  ): Promise<Buffer> {
    const queries: Record<DataLayer, () => Prisma.Sql> = {
      places: () => pointsTile(placePoints(filter), z, x, y),
      localities: () => pointsTile(localityPoints(filter), z, x, y),
      areas: () => areasTile(filter, z, x, y),
      outside: () => outsideTile(filter, z, x, y),
    };
    const [{ tile }] = await this.read<{ tile: Uint8Array }>(queries[layer]());
    return Buffer.from(tile);
  }

  async summary(filter: DataMapFilterDto): Promise<DataMapSummary> {
    const [places, localities, areas, streets] = await Promise.all([
      this.places(filter),
      this.localities(filter),
      this.areas(filter),
      this.prisma.street.count({
        where: filter.country
          ? { country: { code: filter.country.toUpperCase() } }
          : {},
      }),
    ]);
    return { places, localities, areas, streets };
  }

  private async places(
    filter: DataMapFilterDto,
  ): Promise<DataMapSummary['places']> {
    const from = Prisma.sql`places p
      JOIN countries k ON k.id = p."countryId"
      LEFT JOIN categories c ON c.id = p."categoryId"`;
    const without = (field: keyof DataMapFilterDto) =>
      placeConditions({ ...filter, [field]: undefined });
    const [[total], categories, sources, [missing]] = await Promise.all([
      this.read<Total>(Prisma.sql`
        SELECT count(*)::int AS count, ${boundsOf(Prisma.sql`p.location::geometry`)} AS bounds
          FROM ${from} WHERE ${placeConditions(filter)}`),
      this.read<DataMapSummary['places']['categories'][number]>(Prisma.sql`
        SELECT c.slug, c.name, count(*)::int AS count
          FROM ${from} WHERE ${without('category')}
         GROUP BY c.slug, c.name ORDER BY count DESC, c.slug`),
      this.read<DataMapSummary['places']['sources'][number]>(Prisma.sql`
        SELECT p.source, count(*)::int AS count
          FROM ${from} WHERE ${without('source')}
         GROUP BY p.source ORDER BY count DESC`),
      this.read<DataMapSummary['places']['missing']>(Prisma.sql`
        SELECT ${missingCount('category')} AS category,
               ${missingCount('address')} AS address,
               ${missingCount('phone')} AS phone,
               ${missingCount('openingHours')} AS "openingHours"
          FROM ${from} WHERE ${without('missing')}`),
    ]);
    return { ...total, categories, sources, missing };
  }

  private async localities(
    filter: DataMapFilterDto,
  ): Promise<DataMapSummary['localities']> {
    const from = Prisma.sql`localities p JOIN countries k ON k.id = p."countryId"`;
    const [[total], kinds] = await Promise.all([
      this.read<Total>(Prisma.sql`
        SELECT count(*)::int AS count, ${boundsOf(Prisma.sql`p.center::geometry`)} AS bounds
          FROM ${from} WHERE ${localityConditions(filter)}`),
      this.read<DataMapSummary['localities']['kinds'][number]>(Prisma.sql`
        SELECT p.kind::text AS kind, count(*)::int AS count
          FROM ${from} WHERE ${localityConditions({ ...filter, kind: undefined })}
         GROUP BY p.kind ORDER BY count DESC`),
    ]);
    return { ...total, kinds };
  }

  private async areas(
    filter: DataMapFilterDto,
  ): Promise<DataMapSummary['areas']> {
    const from = Prisma.sql`admin_area a JOIN countries k ON k.id = a."countryId"`;
    const [[total], levels] = await Promise.all([
      this.read<Total>(Prisma.sql`
        SELECT count(*)::int AS count, ${boundsOf(Prisma.sql`a.boundary`)} AS bounds
          FROM ${from} WHERE ${areaConditions(filter)}`),
      this.read<DataMapSummary['areas']['levels'][number]>(Prisma.sql`
        SELECT a.level, count(*)::int AS count,
               CASE WHEN count(DISTINCT a."localType") = 1 THEN min(a."localType") END AS name
          FROM ${from} WHERE ${areaConditions({ ...filter, level: undefined })}
         GROUP BY a.level ORDER BY a.level`),
    ]);
    return { ...total, levels };
  }

  /**
   * Without JIT: PostgreSQL would take longer to compile these queries than to
   * run them.
   */
  private async read<Row>(query: Prisma.Sql): Promise<Row[]> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL jit = off`;
        return tx.$queryRaw<Row[]>(query);
      },
      // An import or a build may keep the computer busy.
      { maxWait: 15_000, timeout: 30_000 },
    );
  }
}
