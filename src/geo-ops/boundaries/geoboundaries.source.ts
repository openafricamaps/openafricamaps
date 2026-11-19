import { fetchWithTimeout } from './fetch-with-timeout';

const META_TIMEOUT_MS = 30_000;
const GEOJSON_TIMEOUT_MS = 120_000;

export interface GeoBoundariesMetadata {
  boundaryISO?: string;
  boundaryType?: string;
  simplifiedGeometryGeoJSON?: string;
  gjDownloadURL?: string;
}

export interface GeoBoundariesFeature {
  properties?: {
    shapeID?: string;
    shapeISO?: string;
    shapeName?: string;
    name?: string;
  };
  geometry?: unknown;
}

export interface GeoBoundariesFeatureCollection {
  features?: GeoBoundariesFeature[];
}

/**
 * Fetches geoBoundaries gbOpen GeoJSON FeatureCollection for an ISO3 + ADM level,
 * preferring simplified geometry for fast ingestion and low RAM footprint.
 */
export async function fetchGeoBoundariesGeoJson(
  iso3: string,
  level: number,
  log?: (msg: string) => Promise<void>,
): Promise<GeoBoundariesFeatureCollection | null> {
  const adm = `ADM${level}`;
  const metaUrl = `https://www.geoboundaries.org/api/current/gbOpen/${iso3.toUpperCase()}/${adm}/`;
  try {
    const metaResp = await fetchWithTimeout(metaUrl, META_TIMEOUT_MS);
    if (!metaResp.ok) return null;
    const rawMeta = (await metaResp.json()) as
      GeoBoundariesMetadata | GeoBoundariesMetadata[];
    const meta = Array.isArray(rawMeta) ? rawMeta[0] : rawMeta;
    const downloadUrl = meta?.simplifiedGeometryGeoJSON || meta?.gjDownloadURL;
    if (!downloadUrl) return null;

    if (log) {
      await log(
        `Downloading geoBoundaries ${adm} for ${iso3.toUpperCase()}...`,
      );
    }
    const geoResp = await fetchWithTimeout(downloadUrl, GEOJSON_TIMEOUT_MS);
    if (!geoResp.ok) return null;
    return (await geoResp.json()) as GeoBoundariesFeatureCollection;
  } catch {
    return null;
  }
}
