import { defaultLanguage } from '../../settings/languages';
import type { PrismaService } from '../../prisma/prisma.service';
import type { LatLng } from '../coordinates';
import { encodePlusCode, townPlusCode } from '../geocoding/plus-code';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { InstructionLanguage } from '../routing/instruction-phrases';
import { breadcrumb as areaBreadcrumb } from './area-breadcrumb.query';
import { cardinalOf, humanAddress } from './human-address';
import {
  bestLandmarkNear,
  coveredCountryAt,
  deepestAreaAt,
  localityCovering,
  pointGeom,
  specificLocalityNear,
} from './reverse-geocode.sql';

/**
 * Reverse geocoding: coordinates -> deepest administrative area, neighbourhood
 * (OSM polygon / clipped Voronoi cell / nearest fallback), best-known landmark
 * within 500m, a spoken-style address, and Plus Code.
 */
export async function reverseGeocode(
  prisma: PrismaService,
  point: LatLng,
  language: InstructionLanguage = defaultLanguage(),
) {
  const geom = pointGeom(point);

  const countryRows = await coveredCountryAt(prisma, geom);
  const country = countryRows[0];
  if (!country) {
    throw PublicApiError.unprocessable(
      PublicErrorCode.LOCATION_NOT_COVERED,
      'Ce point ne se trouve dans aucun pays actuellement couvert par OpenAfricaMaps.',
    );
  }

  const [areaRows, coverRows, landmarkRows] = await Promise.all([
    deepestAreaAt(prisma, geom, country.id),
    localityCovering(prisma, geom, country.id),
    bestLandmarkNear(prisma, geom, country.id),
  ]);

  const breadcrumb = areaRows[0]
    ? await areaBreadcrumb(prisma, areaRows[0].id)
    : [];

  const coveredLocality = coverRows[0];
  const nearLocality = coveredLocality
    ? null
    : (await specificLocalityNear(prisma, geom, country.id))[0];
  const locality = coveredLocality ?? nearLocality ?? null;
  const nearby = landmarkRows[0];
  const landmark = nearby
    ? {
        id: nearby.id,
        name: nearby.name,
        category: nearby.category,
        distanceMeters: Math.round(Number(nearby.distance)),
        /** Where the point is, seen from the landmark. */
        direction: nearby.bearing === null ? null : cardinalOf(nearby.bearing),
      }
    : null;

  const globalCode = encodePlusCode(point.latitude, point.longitude);
  const localCode = townPlusCode(globalCode, point.latitude, point.longitude);

  let resolution: 'POLYGON' | 'VORONOI' | 'NEAREST' = 'NEAREST';
  if (coveredLocality) {
    resolution =
      coveredLocality.source === 'DERIVED_VORONOI' ? 'VORONOI' : 'POLYGON';
  } else if (areaRows[0]) {
    resolution = 'POLYGON';
  }

  return {
    country: { code: country.code, name: country.name },
    breadcrumb,
    locality: locality
      ? {
          id: locality.id,
          name: locality.name,
          kind: locality.kind,
          distanceMeters: Math.round(Number(locality.distance)),
        }
      : null,
    landmark,
    humanAddress: humanAddress(
      {
        landmark,
        areas: [
          ...(locality ? [locality.name] : []),
          ...breadcrumb.map((area) => area.name).reverse(),
          ...(locality || breadcrumb.length > 0 ? [] : [country.name]),
        ],
      },
      language,
    ),
    plusCode: {
      global: globalCode,
      local: localCode,
    },
    resolution,
  };
}
