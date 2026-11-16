/**
 * Traduction GeoJSON → WKT, PURE et sans base.
 *
 * POURQUOI CE FICHIER EXISTE
 * L'ancien import des routes construisait son `LINESTRING(...)` à la main. Le jour
 * où l'eau (`Waterway`, tracé) et les surfaces (`WaterBody`, `GreenArea`,
 * polygones) sont entrées dans la Base Map, la même traduction s'est répétée —
 * et une traduction dupliquée est la garantie qu'un correctif n'en touchera
 * qu'une copie. Elle vit donc ICI, une fois, et se teste sans PostGIS.
 *
 * CE QU'ELLE NE FAIT PAS : aucune validation topologique (auto-intersection,
 * anneaux inversés). C'est le travail de PostGIS à l'écriture
 * (`ST_MakeValid`/`ST_CollectionExtract`, voir `sync/water/`/`sync/green/`),
 * pas d'un formateur de chaîne. Ici on n'écarte que l'inexploitable : une
 * géométrie du mauvais type, ou trop pauvre pour être une ligne/surface.
 */

/** Un couple `[longitude, latitude]` — l'ordre GeoJSON. */
export type Position = [number, number];

/** Rend `x y` pour un point, en préservant la précision d'origine. */
function pointWkt(point: Position): string {
  return `${point[0]} ${point[1]}`;
}

/**
 * `LINESTRING(...)` d'une ligne GeoJSON.
 *
 * `null` quand la ligne a moins de deux points : un tronçon d'un seul point
 * n'est pas une ligne.
 */
export function lineStringWkt(coordinates: Position[]): string | null {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  return `LINESTRING(${coordinates.map(pointWkt).join(', ')})`;
}

/** `(x y, x y, …)` d'un anneau. `null` si l'anneau est trop pauvre (< 4 points fermés). */
function ringWkt(ring: Position[]): string | null {
  // Un anneau valide a au moins quatre positions (le premier point répété en
  // dernier). En deçà, ce n'est pas une surface — on l'écarte plutôt que de
  // produire un WKT qu'`ST_GeomFromText` rejetterait.
  if (!Array.isArray(ring) || ring.length < 4) return null;
  return `(${ring.map(pointWkt).join(', ')})`;
}

/** `((anneau extérieur),(trou),…)` d'un polygone GeoJSON. */
function polygonBodyWkt(rings: Position[][]): string | null {
  if (!Array.isArray(rings) || rings.length === 0) return null;
  const parts: string[] = [];
  for (const ring of rings) {
    const wkt = ringWkt(ring);
    // Un anneau extérieur illisible condamne le polygone ; un trou illisible
    // est simplement ignoré, la surface pleine reste correcte.
    if (!wkt) {
      if (parts.length === 0) return null;
      continue;
    }
    parts.push(wkt);
  }
  return parts.length > 0 ? `(${parts.join(', ')})` : null;
}

/**
 * `MULTIPOLYGON(...)` d'un `Polygon` OU d'un `MultiPolygon` GeoJSON.
 *
 * TOUJOURS un MultiPolygon en sortie, y compris pour un `Polygon` simple : la
 * colonne cible (`geometry(MultiPolygon,4326)`) est uniforme, et un seul type
 * en base évite un `CASE` à chaque écriture. Un `Polygon` seul devient
 * `MULTIPOLYGON((...))`.
 *
 * `null` quand aucun anneau exploitable ne subsiste — l'appelant écarte alors
 * l'objet, il n'écrit jamais une surface vide.
 */
export function multiPolygonWkt(geometry: {
  type: string;
  coordinates: unknown;
}): string | null {
  if (!geometry) return null;

  if (geometry.type === 'Polygon') {
    const body = polygonBodyWkt(geometry.coordinates as Position[][]);
    return body ? `MULTIPOLYGON(${body})` : null;
  }

  if (geometry.type === 'MultiPolygon') {
    const polygons = geometry.coordinates as Position[][][];
    if (!Array.isArray(polygons) || polygons.length === 0) return null;
    const bodies: string[] = [];
    for (const rings of polygons) {
      const body = polygonBodyWkt(rings);
      if (body) bodies.push(body);
    }
    return bodies.length > 0 ? `MULTIPOLYGON(${bodies.join(', ')})` : null;
  }

  // Point, LineString, GeometryCollection… : rien à faire d'une surface ici.
  return null;
}
