import { EXCLUDED_TAGS } from './classification-filters';
import { NAME_KEYWORD_RULES } from './name-keyword-rules';
import { OSM_TO_18_CATEGORIES } from './osm-category-tags';
import { isTransitStop } from './transit-stop';

/** Noms qui désignent un lieu de culte (Règle 2). */
const WORSHIP_KEYWORDS = [
  'mosque',
  'misiri',
  'jumu',
  'zaouia',
  'eglise',
  'église',
  'paroisse',
  'cathedrale',
  'cathédrale',
  'chapelle',
  'temple',
];

const has = (name: string, keywords: readonly string[]) =>
  keywords.some((keyword) => name.includes(keyword));

function isExcluded(tags: Record<string, string>): boolean {
  return Object.entries(tags).some(([key, val]) =>
    EXCLUDED_TAGS.has(`${key}:${val}`),
  );
}

/**
 * Un arrêt nommé d'après un lieu connu (« Mairie Da ») : un bon repère, à
 * garder même sans catégorie.
 */
export function isLandmarkStop(
  tags: Record<string, string>,
  name: string,
): boolean {
  return (
    isTransitStop(tags) &&
    !isExcluded(tags) &&
    classifyOsmElement({}, name) !== null
  );
}

/**
 * Détermine la catégorie exacte avec priorité :
 * 1. Tag OSM direct
 * 2. Regex sémantique sur le nom (ex: Mosquée, CSCOM, École, Station, Boulangerie)
 * 3. Tag shop / craft
 * 4. null (si aucun match fiable, pour être exclu proprement)
 *
 * Le nom d'un arrêt de transport ne compte pas : il cite le lieu d'à côté
 * (« Pharmacie Da »). Seules ses étiquettes peuvent lui donner une catégorie.
 */
export function classifyOsmElement(
  tags: Record<string, string>,
  name: string,
): string | null {
  const lowerName = isTransitStop(tags) ? '' : name.toLowerCase();

  // Règle 1 : Tags exclus / parasites
  if (isExcluded(tags)) return null;

  // Règle 2 : Priorité absolue aux lieux de culte (Mosquées, Églises)
  if (
    tags.amenity === 'place_of_worship' ||
    tags.religion === 'muslim' ||
    tags.religion === 'christian' ||
    has(lowerName, WORSHIP_KEYWORDS)
  ) {
    // Si c'est une pharmacie ou école nommée d'après une mosquée
    if (has(lowerName, ['pharmacie', 'pharma'])) return 'pharmacie';
    if (has(lowerName, ['ecole', 'école', 'lycee', 'lycée']))
      return 'education-ecole';
    return 'lieu-de-culte';
  }

  // Règle 3 : Mappage direct par tag OSM
  for (const [tagKey, slug] of Object.entries(OSM_TO_18_CATEGORIES)) {
    const [key, val] = tagKey.split(':');
    if (tags[key] === val) return slug;
  }

  // Règle 4 : Analyse sémantique par mots-clés dans le nom
  for (const [slug, keywords] of NAME_KEYWORD_RULES) {
    if (has(lowerName, keywords)) return slug;
  }

  // Règle 5 : Si tag générique shop/craft restant
  if (tags.shop) return 'boutique-kiosque';
  if (tags.craft) return 'garage-reparation';

  // Aucun match propre -> Retourne null pour rejeter le bruit
  return null;
}
