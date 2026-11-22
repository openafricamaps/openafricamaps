/** Un objet GeoJSON tel qu'osmium le produit. */
export interface OsmiumFeature {
  type: 'Feature';
  /** `n472015329` — type OSM puis identifiant, grâce à `-u type_id`. */
  id?: string;
  geometry: {
    type: 'Point' | 'LineString' | 'Polygon' | 'MultiPolygon';
    coordinates: unknown;
  } | null;
  properties: Record<string, string>;
}

/**
 * Parcourt un fichier GeoJSON par lignes, objet par objet.
 *
 * À MÉMOIRE CONSTANTE, quelle que soit la taille du fichier : c'est tout
 * l'intérêt du format `geojsonseq`. Un `JSON.parse` du fichier entier
 * fonctionnerait sur le Mali et échouerait sur le Nigeria.
 */
export async function* readFeatures(
  path: string,
): AsyncGenerator<OsmiumFeature> {
  const { createReadStream } = await import('fs');
  const { createInterface } = await import('readline');

  const lines = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const line of lines) {
    const trimmed = line.trim();
    // `geojsonseq` autorise un séparateur RS (U+001E) en tête de ligne.
    const clean = trimmed.startsWith('') ? trimmed.slice(1) : trimmed;
    if (clean.length === 0) continue;

    try {
      yield JSON.parse(clean) as OsmiumFeature;
    } catch {
      // Une ligne illisible ne doit pas interrompre l'import de dix mille
      // autres. Elle est ignorée ; le compteur d'objets écartés la reflétera.
      continue;
    }
  }
}

/**
 * Identité OpenAfricaMaps d'un objet exporté : `n472015329` devient `node/472015329`.
 *
 * Renvoie `null` quand l'export ne porte pas d'identifiant — l'appelant décide
 * alors s'il écarte l'objet ou s'il dérive une clé. Inventer un identifiant ici
 * ferait dupliquer l'objet à chaque exécution.
 */
export function featureExternalId(feature: OsmiumFeature): string | null {
  const raw = feature.id;
  if (!raw || raw.length < 2) return null;

  const prefix = raw[0];
  const digits = raw.slice(1);
  if (!/^\d+$/.test(digits)) return null;

  // `osmium export -u type_id` exports polygon areas with prefix `a`:
  // libosmium encodes even area IDs as `way_id * 2` and odd ones as `rel_id * 2 + 1`.
  if (prefix === 'a') {
    const areaId = BigInt(digits);
    const isRelation = (areaId & 1n) === 1n;
    const osmId = areaId >> 1n;
    if (osmId <= 0n) return null;
    return `${isRelation ? 'relation' : 'way'}/${osmId.toString()}`;
  }

  const kind = { n: 'node', w: 'way', r: 'relation' }[prefix];
  if (!kind) return null;

  return `${kind}/${digits}`;
}
