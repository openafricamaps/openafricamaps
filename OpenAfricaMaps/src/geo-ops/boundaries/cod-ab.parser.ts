/** Lecture des GeoJSON COD-AB (`admN_pcode`, `admN_name`…) en lignes d'aires. */
export interface AreaRow {
  level: number;
  pcode: string;
  parentPcode: string | null;
  name: string;
  altNames: Array<{ lang: string; name: string }>;
  areaKm2: number | null;
  validOn: string | null;
  geojson: string;
}

export interface MultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: unknown;
}

interface RawGeometry {
  type?: unknown;
  coordinates?: unknown;
}

interface RawFeature {
  properties?: Record<string, unknown> | null;
  geometry?: unknown;
}

interface RawFeatureCollection {
  features?: unknown;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

export function toMultiPolygon(geom: unknown): MultiPolygonGeometry | null {
  if (!geom || typeof geom !== 'object') return null;
  const candidate = geom as RawGeometry;
  if (candidate.type === 'MultiPolygon') {
    return { type: 'MultiPolygon', coordinates: candidate.coordinates };
  }
  if (candidate.type === 'Polygon') {
    return { type: 'MultiPolygon', coordinates: [candidate.coordinates] };
  }
  return null;
}

export function toAreaRows(geojson: unknown, level: number): AreaRow[] {
  const out: AreaRow[] = [];
  const rawFeatures = (geojson as RawFeatureCollection | null | undefined)
    ?.features;
  const features = Array.isArray(rawFeatures)
    ? (rawFeatures as RawFeature[])
    : [];

  for (const f of features) {
    const p: Record<string, unknown> =
      f?.properties && typeof f.properties === 'object' ? f.properties : {};
    const pcode = asNonEmptyString(p[`adm${level}_pcode`]);
    const name = asNonEmptyString(p[`adm${level}_name`]);
    if (!pcode || !name) continue;

    const multi = toMultiPolygon(f.geometry);
    if (!multi) continue;

    const altNames: Array<{ lang: string; name: string }> = [];
    for (const i of [1, 2, 3]) {
      const alt = asNonEmptyString(p[`adm${level}_name${i}`]);
      const lang =
        asNonEmptyString(p[i === 1 ? 'lang1' : `lang${i}`]) ??
        asNonEmptyString(p.lang) ??
        'fr';
      if (alt && alt !== name) {
        altNames.push({
          lang: lang.slice(0, 5),
          name: alt,
        });
      }
    }
    const refName = asNonEmptyString(p[`adm${level}_ref_name`]);
    if (refName && refName !== name) {
      altNames.push({ lang: 'fr', name: refName });
    }

    const area = p[`adm${level}_area_sqkm`] ?? p.area_sqkm ?? p.shape_area;
    const parentPcode =
      level > 1 ? asNonEmptyString(p[`adm${level - 1}_pcode`]) : null;
    const validOn = asNonEmptyString(p.validOn);

    out.push({
      level,
      pcode,
      parentPcode,
      name,
      altNames,
      areaKm2:
        area !== undefined && area !== null && !Number.isNaN(Number(area))
          ? Number(area)
          : null,
      validOn,
      geojson: JSON.stringify(multi),
    });
  }

  return out;
}
