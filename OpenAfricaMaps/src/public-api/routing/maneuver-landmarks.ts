import type { PrismaService } from '../../prisma/prisma.service';
import { landmarkRank } from '../geo/landmark-rank.sql';
import { Prisma } from '@prisma/client';
import type { ManeuverLandmark, RouteManeuver } from './route-maneuver.types';
import type { RouteResult } from './routing.types';

/** Un repère plus loin du carrefour ne désigne plus CE carrefour. */
const SEARCH_RADIUS_METERS = 50;
/** Lieux signalés sur la rue (pharmacie, école, mosquée…), pas une boutique sans enseigne. */
const MIN_PROMINENCE = 20;
/** En deçà, le repère est au carrefour même, ni avant ni après. */
const AT_JUNCTION_METERS = 10;

/**
 * Associe un repère visible aux virages sans nom de rue, en une requête pour
 * tout l'itinéraire. Les autres manœuvres restent telles quelles.
 */
export async function withLandmarks(
  prisma: PrismaService,
  result: RouteResult,
): Promise<RouteResult> {
  const targets = result.routes
    .flatMap((route) => route.legs)
    .flatMap((leg) => leg.maneuvers)
    .filter(needsLandmark);
  if (targets.length === 0) return result;

  const found = await landmarksAt(prisma, targets);
  const enrich = (maneuver: RouteManeuver): RouteManeuver => {
    const landmark = found.get(maneuver);
    return landmark ? { ...maneuver, landmark } : maneuver;
  };
  return {
    ...result,
    routes: result.routes.map((route) => ({
      ...route,
      legs: route.legs.map((leg) => ({
        ...leg,
        maneuvers: leg.maneuvers.map(enrich),
      })),
    })),
  };
}

/** Une manœuvre combinée est déjà longue à dire ; un nom de rue suffit. */
function needsLandmark(maneuver: RouteManeuver): boolean {
  return (
    ['turn', 'fork', 'roundabout'].includes(maneuver.type) &&
    !maneuver.streetName &&
    !maneuver.secondary
  );
}

async function landmarksAt(
  prisma: PrismaService,
  maneuvers: RouteManeuver[],
): Promise<Map<RouteManeuver, ManeuverLandmark>> {
  const distance = Prisma.sql`ST_Distance(p.location, m.point)`;
  const rows = await prisma.$queryRaw<
    Array<{
      i: number;
      id: string;
      name: string;
      category: string | null;
      distance: number;
      bearing: number | null;
    }>
  >`
    SELECT (t.i - 1)::int AS i, near.*
      FROM unnest(
             ${maneuvers.map((m) => m.location.longitude)}::float8[],
             ${maneuvers.map((m) => m.location.latitude)}::float8[]
           ) WITH ORDINALITY AS t(lng, lat, i)
     CROSS JOIN LATERAL (
       SELECT ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326)::geography AS point
     ) m
     CROSS JOIN LATERAL (
       SELECT p.id, p.name, c.slug AS category,
              ${distance} AS distance,
              degrees(ST_Azimuth(m.point, p.location)) AS bearing
         FROM places p
         JOIN countries co ON co.id = p."countryId" AND co.status = 'READY'
         LEFT JOIN categories c ON c.id = p."categoryId"
        WHERE ST_DWithin(p.location, m.point, ${SEARCH_RADIUS_METERS})
          AND p."prominenceScore" >= ${MIN_PROMINENCE}
          AND btrim(p.name) <> ''
        ORDER BY ${landmarkRank(distance)}, p.id
        LIMIT 1
     ) near
  `;

  return new Map(
    rows.map((row) => {
      const maneuver = maneuvers[row.i];
      return [
        maneuver,
        {
          id: row.id,
          name: row.name.trim(),
          category: row.category,
          distanceMeters: Math.round(row.distance),
          position: landmarkPosition(
            row.distance,
            row.bearing,
            maneuver.bearingBefore,
          ),
        },
      ];
    }),
  );
}

/** Le repère est-il dépassé avant de tourner, ou encore devant ? */
export function landmarkPosition(
  distanceMeters: number,
  landmarkBearing: number | null,
  travelBearing: number | undefined,
): ManeuverLandmark['position'] {
  if (landmarkBearing === null || travelBearing === undefined) return 'at';
  const angle = ((landmarkBearing - travelBearing) * Math.PI) / 180;
  const ahead = distanceMeters * Math.cos(angle);
  if (ahead < -AT_JUNCTION_METERS) return 'after';
  return ahead > AT_JUNCTION_METERS ? 'before' : 'at';
}
