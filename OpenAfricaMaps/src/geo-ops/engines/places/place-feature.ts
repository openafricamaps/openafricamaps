import {
  featureExternalId,
  type OsmiumFeature,
} from '../../../sync/pbf/features';
import {
  preparePlace,
  type PreparedPlace,
} from '../../../sync/places/prepared-place';

/**
 * Les lieux OSM sont des nœuds, des contours de bâtiment/campus (Polygon/MultiPolygon)
 * ou des chemins fermés exportés en LineString par osmium (ex: hôpitaux, aéroports).
 */
const PLACE_GEOMETRY_TYPES = new Set([
  'Point',
  'LineString',
  'Polygon',
  'MultiPolygon',
]);

/**
 * Transforme un objet exporté en lieu prêt à écrire.
 *
 * Un contour de bâtiment n'a pas de coordonnée propre : on prend un point
 * REPRÉSENTATIF de son enveloppe. La précision au mètre n'a aucune importance
 * pour une épingle sur une carte, et la calculer exactement coûterait un
 * aller-retour PostGIS par lieu.
 */
export function prepareFeature(
  feature: OsmiumFeature,
  categories: Set<string>,
): PreparedPlace | null {
  const geometry = feature.geometry;
  if (!geometry || !PLACE_GEOMETRY_TYPES.has(geometry.type)) return null;

  const position = representativePoint(geometry);
  if (!position) return null;

  // L'identité vient de l'export (`-u type_id`). Sans elle, on écarte plutôt
  // que d'inventer une clé : une clé dérivée de la position change dès qu'un
  // contributeur déplace l'objet d'un mètre, et le lieu se dupliquerait au
  // passage suivant.
  const osmRef = featureExternalId(feature);
  if (!osmRef) return null;

  const tags = feature.properties ?? {};

  return preparePlace({
    osmRef,
    tags,
    latitude: position[1],
    longitude: position[0],
    knownCategories: categories,
  });
}

/** Coordonnée représentative d'une géométrie, en [longitude, latitude]. */
function representativePoint(
  geometry: OsmiumFeature['geometry'],
): [number, number] | null {
  if (!geometry) return null;

  if (geometry.type === 'Point') {
    const point = geometry.coordinates as [number, number];
    return Array.isArray(point) && point.length >= 2 ? point : null;
  }

  // Contour linéaire (way fermé exporté en LineString) ou anneau extérieur du premier polygone.
  const ring =
    geometry.type === 'LineString'
      ? ((geometry.coordinates as [number, number][]) ?? [])
      : geometry.type === 'Polygon'
        ? ((geometry.coordinates as [number, number][][])[0] ?? [])
        : ((geometry.coordinates as [number, number][][][])[0]?.[0] ?? []);

  if (ring.length === 0) return null;

  const sum = ring.reduce(
    (acc, point) => [acc[0] + point[0], acc[1] + point[1]],
    [0, 0],
  );
  return [sum[0] / ring.length, sum[1] / ring.length];
}
