/**
 * La logique de la recherche OpenAfricaMaps qui n'a pas besoin de base : normaliser ce
 * que tape l'utilisateur, reconnaître « pharmacie », classer les résultats.
 * Le fournisseur (`local.provider.ts`) n'y ajoute que le SQL.
 */

/** Comme `graph.segments.search_text` : minuscules, sans accents, espaces simples. */
export function normalizeQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[^\p{L}\p{N}' -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Les mots du texte ; les articles d'une lettre (« l' », « d' ») ne cherchent rien. */
export function queryTokens(normalized: string): string[] {
  return normalized
    .split(/[\s']+/)
    .filter((t) => t.length >= 2 || /^\d$/.test(t));
}

/**
 * Ce que l'on dit pour désigner un type de lieu → les catégories de
 * `graph.pois`. « pharmacie » trouve les pharmacies même quand leur nom n'en
 * contient pas le mot (« Santé Plus »).
 */
const CATEGORY_WORDS: Record<string, string[]> = {
  pharmacie: ['pharmacy'],
  hopital: ['hospital'],
  clinique: ['clinic', 'community_health_center'],
  dispensaire: ['clinic', 'community_health_center'],
  medecin: ['doctors'],
  docteur: ['doctors'],
  ecole: ['school', 'kindergarten'],
  lycee: ['school'],
  college: ['college', 'school'],
  universite: ['university'],
  marche: ['marketplace'],
  banque: ['bank'],
  distributeur: ['atm'],
  station: ['fuel', 'bus_station'],
  essence: ['fuel'],
  carburant: ['fuel'],
  restaurant: ['restaurant', 'fast_food'],
  cafe: ['cafe'],
  bar: ['bar'],
  hotel: ['hotel', 'guest_house', 'hostel'],
  auberge: ['guest_house', 'hostel'],
  mosquee: ['place_of_worship'],
  eglise: ['place_of_worship'],
  police: ['police'],
  commissariat: ['police'],
  mairie: ['townhall'],
  supermarche: ['supermarket'],
  boulangerie: ['bakery'],
  boucherie: ['butcher'],
  quincaillerie: ['hardware'],
  garage: ['car_repair'],
  poste: ['post_office'],
  coiffeur: ['hairdresser'],
  gare: ['bus_station'],
};

/** Catégories visées quand la requête EST un nom de type (au singulier ou pluriel). */
export function categoriesFor(normalized: string): string[] {
  const word = normalized.replace(/s$/, '');
  return CATEGORY_WORDS[word] ?? CATEGORY_WORDS[normalized] ?? [];
}

/** Mots qui ne désignent rien : « hôpital DU point g » cherche « point g ». */
const STOPWORDS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'l',
  'd',
  'a',
  'au',
  'aux',
  'en',
  'et',
  'pres',
  'sur',
  'dans',
]);

/**
 * Une requête qui NOMME un type de lieu, seul ou avec un nom : « pharmacie »,
 * « hôpital point g ». `categories` : les catégories visées ; `rest` : ce qu'il
 * reste à chercher dans le NOM (vide pour « pharmacie » seul).
 *
 * `null` quand aucun mot n'est un type (« avenue de l'oua », « sotuba »).
 * Un seul type est reconnu, le premier : « hôtel restaurant » est ambigu, et on
 * préfère le traiter comme un nom plutôt que de deviner.
 */
export function typeQuery(
  normalized: string,
): { categories: string[]; rest: string[] } | null {
  const tokens = queryTokens(normalized);
  const typeIndex = tokens.findIndex((t) => categoriesFor(t).length > 0);
  if (typeIndex === -1) return null;
  const rest = tokens.filter((t, i) => i !== typeIndex && !STOPWORDS.has(t));
  // Un autre mot de type (« hôtel restaurant ») : ambigu, c'est un nom.
  if (rest.some((t) => categoriesFor(t).length > 0)) return null;
  return { categories: categoriesFor(tokens[typeIndex]), rest };
}

/**
 * La part des mots de la requête que le nom contient (0 → 1). « aéroport bamako
 * sénou » trouve « Aéroport International … Senou » à 2 mots sur 3 : le nom
 * officiel ne répète pas « bamako ». Les mots-outils (« de », « du »…) ne comptent pas.
 */
export function tokenCoverage(nameSearch: string, normalized: string): number {
  const tokens = queryTokens(normalized).filter((t) => !STOPWORDS.has(t));
  if (tokens.length === 0) return 1;
  const name = nameSearch.trim();
  return tokens.filter((t) => name.includes(t)).length / tokens.length;
}

export type MatchKind = 'exact' | 'prefix' | 'word' | 'contains' | 'fuzzy';

/** Comment le nom (déjà normalisé) répond à la requête. */
export function matchKind(nameSearch: string, normalized: string): MatchKind {
  const name = nameSearch.trim();
  if (name === normalized) return 'exact';
  if (name.startsWith(normalized)) return 'prefix';
  if (name.includes(` ${normalized}`)) return 'word';
  if (name.includes(normalized)) return 'contains';
  return 'fuzzy';
}

const KIND_SCORE: Record<MatchKind, number> = {
  exact: 100,
  prefix: 80,
  word: 65,
  contains: 50,
  fuzzy: 20,
};

/** Les grandes routes passent avant les ruelles à correspondance égale. */
const ROAD_CLASS_BONUS: Record<string, number> = {
  motorway: 6,
  trunk: 6,
  primary: 5,
  secondary: 4,
  tertiary: 3,
  residential: 1,
};

export interface ScoreInput {
  kind: MatchKind;
  /** Similarité trigramme (0 → 1) : départage les fautes de frappe. */
  similarity: number;
  roadClass?: string;
  /** Distance en mètres à la position de l'appelant, si elle est connue. */
  distanceMeters?: number | null;
  /** Le lieu est de la catégorie demandée (« pharmacie » → une pharmacie). */
  categoryHit?: boolean;
  /** Part des mots de la requête présents dans le nom (0 → 1) ; 1 si inconnue. */
  coverage?: number;
}

/**
 * Plus c'est haut, mieux c'est. La correspondance du texte pèse le plus ; la
 * proximité départage — elle ne remonte jamais un mauvais résultat devant un
 * bon (au plus +15, contre 15 points d'écart entre deux types de correspondance).
 */
export function score(input: ScoreInput): number {
  // La proximité départage, elle ne rachète pas un résultat qui ne dit presque rien
  // de ce qu'on a tapé : elle pèse comme la part des mots trouvés.
  const proximity =
    input.distanceMeters == null
      ? 0
      : (15 / (1 + input.distanceMeters / 3000)) * (input.coverage ?? 1);
  return (
    KIND_SCORE[input.kind] +
    input.similarity * 10 +
    (ROAD_CLASS_BONUS[input.roadClass ?? ''] ?? 0) +
    (input.categoryHit ? 5 : 0) +
    (input.coverage ?? 1) * 25 +
    proximity
  );
}
