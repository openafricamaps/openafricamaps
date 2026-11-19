import type { PrismaService } from '../../prisma/prisma.service';
import type { LatLng } from '../coordinates';
import { encodePlusCode, shortenPlusCode } from '../geocoding/plus-code';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { breadcrumb as areaBreadcrumb } from './area-breadcrumb.query';
import {
  coveredCountryAt,
  deepestAreaAt,
  localityCovering,
  nearestLandmarkNear,
  pointGeom,
  specificLocalityNear,
} from './reverse-geocode.sql';

/**
 * Reverse geocoding: coordinates -> deepest administrative area, neighbourhood
 * (OSM polygon / clipped Voronoi cell / nearest fallback), nearest landmark
 * within 500m, and Plus Code.
 */
export async function reverseGeocode(prisma: PrismaService, point: LatLng) {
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
    nearestLandmarkNear(prisma, geom, country.id),
  ]);

  const breadcrumb = areaRows[0]
    ? await areaBreadcrumb(prisma, areaRows[0].id)
    : [];

  const coveredLocality = coverRows[0];
  const nearLocality = coveredLocality
    ? null
    : (await specificLocalityNear(prisma, geom, country.id))[0];
  const locality = coveredLocality ?? nearLocality ?? null;
  const landmark = landmarkRows[0] ?? null;

  const globalCode = encodePlusCode(point.latitude, point.longitude);
  const localCode = shortenPlusCode(
    globalCode,
    point.latitude,
    point.longitude,
  );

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
    landmark: landmark
      ? {
          id: landmark.id,
          name: landmark.name,
          category: landmark.category,
          distanceMeters: Math.round(Number(landmark.distance)),
        }
      : null,
    plusCode: {
      global: globalCode,
      local: localCode,
    },
    resolution,
  };
}
