import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  serializeLocality,
  type PublicLocality,
  type GeoJsonMultiPolygon,
} from '../serializers/locality.serializer';
import { localityFilters, type LocalityListParams } from './locality-filters';

export async function listLocalities(
  prisma: PrismaService,
  params: LocalityListParams,
): Promise<PublicLocality[]> {
  const filters = localityFilters(params);

  const where = filters.length > 0 ? Prisma.join(filters, ' ') : Prisma.empty;

  // Le polygone n'est projeté que s'il est demandé. `ST_AsGeoJSON` sur une
  // géométrie non simplifiée renvoie des milliers de sommets : la
  // simplification à ~10 m est invisible à l'écran et divise la charge utile
  // par un ordre de grandeur.
  const geometrySelect = params.withGeometry
    ? Prisma.sql`, ST_AsGeoJSON(ST_SimplifyPreserveTopology(l.boundary, 0.0001)) AS boundary,
                   l.source AS "boundarySource"`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      slug: string;
      kind: string;
      adminAreaId: string | null;
      code: string;
      lat: number;
      lng: number;
      boundary?: string | null;
      boundarySource?: string | null;
    }>
  >`
    SELECT l.id, l.name, l.slug, l.kind::text AS kind, l."adminAreaId",
           c.code,
           ST_Y(l.center::geometry) AS lat,
           ST_X(l.center::geometry) AS lng
           ${geometrySelect}
    FROM localities l
    JOIN countries c ON c.id = l."countryId"
    WHERE l."isActive" = true
    ${where}
    ORDER BY l.name ASC
    LIMIT ${params.limit}
  `;

  return rows.map((r) =>
    serializeLocality(
      { ...r, country: { code: r.code } },
      { latitude: Number(r.lat), longitude: Number(r.lng) },
      params.withGeometry
        ? {
            boundary: r.boundary
              ? (JSON.parse(r.boundary) as GeoJsonMultiPolygon)
              : null,
            // `DERIVED_VORONOI` doit voyager jusqu'au client : c'est ce qui
            // lui permet de tracer en pointillés une limite estimée plutôt
            // que de la faire passer pour officielle.
            isApproximate: r.boundarySource === 'DERIVED_VORONOI',
          }
        : undefined,
    ),
  );
}
