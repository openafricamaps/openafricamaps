import type { PrismaService } from '../../prisma/prisma.service';
import type { LatLng } from '../coordinates';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { breadcrumb as areaBreadcrumb } from './area-breadcrumb.query';
import {
  coveredCountryAt,
  deepestAreaAt,
  pointGeom,
  specificLocalityNear,
} from './reverse-geocode.sql';

/**
 * Reverse geocoding : point vers aire administrative la plus profonde,
 * plus la localité la plus proche.
 *
 * L'interrogation porte sur `admin_area_parts` et non `admin_area` : les
 * polygones y sont découpés par ST_Subdivide à 256 sommets, ce qui resserre
 * les rectangles englobants et raccourcit d'autant le test exact.
 *
 * Tant que les frontières ne sont pas importées, la table est vide : la
 * réponse dégrade proprement vers le pays et la localité la plus proche,
 * en le signalant par `resolution`, plutôt que d'échouer.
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

  const areaRows = await deepestAreaAt(prisma, geom, country.id);
  const breadcrumb = areaRows[0]
    ? await areaBreadcrumb(prisma, areaRows[0].id)
    : [];

  const localityRows = await specificLocalityNear(prisma, geom, country.id);
  const locality = localityRows[0];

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
    // Honnêteté sur la précision : le client peut afficher « approximatif »
    // plutôt que de faire passer une estimation pour une donnée officielle.
    resolution: areaRows[0] ? 'POLYGON' : 'NEAREST',
  };
}
