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

export function toMultiPolygon(geom: any): any | null {
  if (!geom) return null;
  if (geom.type === 'MultiPolygon') return geom;
  if (geom.type === 'Polygon') {
    return { type: 'MultiPolygon', coordinates: [geom.coordinates] };
  }
  return null;
}

export function toAreaRows(geojson: any, level: number): AreaRow[] {
  const out: AreaRow[] = [];

  for (const f of geojson?.features ?? []) {
    const p = f?.properties ?? {};
    const pcode = p[`adm${level}_pcode`];
    const name = p[`adm${level}_name`];
    if (!pcode || !name) continue;

    const multi = toMultiPolygon(f.geometry);
    if (!multi) continue;

    const altNames: Array<{ lang: string; name: string }> = [];
    for (const i of [1, 2, 3]) {
      const alt = p[`adm${level}_name${i}`];
      const lang = p[i === 1 ? 'lang1' : `lang${i}`] ?? p.lang ?? 'fr';
      if (alt && String(alt).trim() && alt !== name) {
        altNames.push({
          lang: String(lang).slice(0, 5),
          name: String(alt).trim(),
        });
      }
    }
    const refName = p[`adm${level}_ref_name`];
    if (refName && refName !== name) {
      altNames.push({ lang: 'fr', name: String(refName).trim() });
    }

    const area = p[`adm${level}_area_sqkm`] ?? p.area_sqkm ?? p.shape_area;
    const parentPcode = level > 1 ? (p[`adm${level - 1}_pcode`] ?? null) : null;

    out.push({
      level,
      pcode: String(pcode).trim(),
      parentPcode: parentPcode ? String(parentPcode).trim() : null,
      name: String(name).trim(),
      altNames,
      areaKm2:
        area !== undefined && area !== null && !isNaN(Number(area))
          ? Number(area)
          : null,
      validOn: p.validOn ? String(p.validOn) : null,
      geojson: JSON.stringify(multi),
    });
  }

  return out;
}
