// ─── Localités ──────────────────────────────────────────────────────────────

/** Une ligne SQL brute, exactement les colonnes sélectionnées par `listLocalities()`. */
export interface LocalityRow {
  id: string;
  name: string;
  slug: string;
  kind: string;
  adminAreaId: string | null;
  country: { code: string };
}

export interface PublicLocality {
  id: string;
  name: string;
  slug: string;
  kind: string;
  countryCode: string | null;
  areaId: string | null;
  location: { latitude: number; longitude: number } | null;
  /**
   * Présent uniquement sur `?geometry=true`. GeoJSON MultiPolygon, donc en
   * [longitude, latitude] — la norme, contrairement au reste de l'API.
   */
  boundary?: GeoJsonMultiPolygon | null;
  /**
   * `true` quand la limite est DÉRIVÉE et non officielle.
   *
   * Les quartiers ouest-africains n'ont pour la plupart aucun tracé publié :
   * OpenAfricaMaps en dérive un par diagramme de Voronoï. Ce drapeau existe pour que
   * l'interface puisse le tracer en pointillés plutôt que de laisser croire à
   * une frontière administrative.
   */
  boundaryIsApproximate?: boolean;
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: [number, number][][][];
}

export function serializeLocality(
  row: LocalityRow,
  center?: { latitude: number; longitude: number } | null,
  geometry?: {
    boundary: GeoJsonMultiPolygon | null;
    isApproximate: boolean;
  },
): PublicLocality {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    kind: row.kind,
    countryCode: row.country?.code ?? null,
    areaId: row.adminAreaId ?? null,
    location: center ?? null,
    ...(geometry
      ? {
          boundary: geometry.boundary,
          boundaryIsApproximate: geometry.isApproximate,
        }
      : {}),
  };
}
