import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { PublicApiError } from '../public-api.errors';
import {
  serializeLocality,
  type PublicLocality,
  type GeoJsonMultiPolygon,
} from '../serializers/locality.serializer';
import {
  localityFilters,
  localityOrder,
  type LocalityListParams,
} from './locality-filters';

export async function listLocalities(
  prisma: PrismaService,
  params: LocalityListParams,
): Promise<PublicLocality[]> {
  const filters = localityFilters(params);

  return selectLocalities(prisma, {
    where: filters.length > 0 ? Prisma.join(filters, ' ') : Prisma.empty,
    order: localityOrder(params.query),
    limit: params.limit,
    withGeometry: params.withGeometry,
  });
}

/** Une localité, avec son contour s'il est demandé et s'il existe. */
export async function findLocality(
  prisma: PrismaService,
  id: string,
  withGeometry: boolean,
): Promise<PublicLocality> {
  const [locality] = await selectLocalities(prisma, {
    where: Prisma.sql`AND l.id = ${id}`,
    order: localityOrder(),
    limit: 1,
    withGeometry,
  });
  if (!locality) {
    throw PublicApiError.notFound(
      `Aucune localité ne correspond à « ${id} ». Cherchez-la par son nom dans /v1/regions/localities.`,
    );
  }
  return locality;
}

async function selectLocalities(
  prisma: PrismaService,
  selection: {
    where: Prisma.Sql;
    order: Prisma.Sql;
    limit: number;
    withGeometry?: boolean;
  },
): Promise<PublicLocality[]> {
  // Le polygone n'est projeté que s'il est demandé. `ST_AsGeoJSON` sur une
  // géométrie non simplifiée renvoie des milliers de sommets : la
  // simplification à ~10 m est invisible à l'écran et divise la charge utile
  // par un ordre de grandeur.
  const geometrySelect = selection.withGeometry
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
    JOIN countries c ON c.id = l."countryId" AND c.status = 'READY'
    WHERE l."isActive" = true
    ${selection.where}
    ORDER BY ${selection.order}
    LIMIT ${selection.limit}
  `;

  return rows.map((r) =>
    serializeLocality(
      { ...r, country: { code: r.code } },
      { latitude: Number(r.lat), longitude: Number(r.lng) },
      selection.withGeometry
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
