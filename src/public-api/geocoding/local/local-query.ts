/**
 * Multilingual search normalization, category detection, ranking and
 * accent-insensitive substring highlighting for OpenAfricaMaps.
 */

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670]/g;

/** Normalizes Latin accents, Arabic variants/diacritics, case and punctuation. */
export function normalizeQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[^\p{L}\p{N}' -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Query tokens; drops single-letter French/English elisions (`l'`, `d'`). */
export function queryTokens(normalized: string): string[] {
  return normalized
    .split(/[\s']+/)
    .filter((t) => t.length >= 2 || /^\d$/.test(t));
}

/**
 * Multilingual category terms -> OSM primary tag values (`places.osmKey` suffix).
 * Covers French, English, Portuguese, Swahili and Arabic.
 */
const CATEGORY_WORDS: Record<string, string[]> = {
  // French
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
  aeroport: ['aerodrome', 'terminal'],

  // English
  pharmacy: ['pharmacy'],
  chemist: ['pharmacy'],
  hospital: ['hospital'],
  clinic: ['clinic', 'community_health_center'],
  doctor: ['doctors'],
  school: ['school', 'kindergarten'],
  university: ['university'],
  market: ['marketplace'],
  marketplace: ['marketplace'],
  bank: ['bank'],
  atm: ['atm'],
  fuel: ['fuel'],
  gas: ['fuel'],
  petrol: ['fuel'],
  mosque: ['place_of_worship'],
  church: ['place_of_worship'],
  supermarket: ['supermarket'],
  bakery: ['bakery'],
  butcher: ['butcher'],
  hardware: ['hardware'],
  mechanic: ['car_repair'],
  post: ['post_office'],
  barber: ['hairdresser'],
  hairdresser: ['hairdresser'],
  airport: ['aerodrome', 'terminal'],

  // Portuguese
  farmacia: ['pharmacy'],
  clinica: ['clinic', 'community_health_center'],
  escola: ['school', 'kindergarten'],
  universidade: ['university'],
  mercado: ['marketplace'],
  banco: ['bank'],
  posto: ['fuel'],
  combustivel: ['fuel'],
  mesquita: ['place_of_worship'],
  igreja: ['place_of_worship'],
  supermercado: ['supermarket'],
  padaria: ['bakery'],
  talho: ['butcher'],
  oficina: ['car_repair'],
  aeroporto: ['aerodrome', 'terminal'],

  // Swahili
  duka: ['convenience', 'supermarket', 'shop'],
  hospitali: ['hospital'],
  kliniki: ['clinic', 'community_health_center'],
  shule: ['school', 'kindergarten'],
  chuo: ['university', 'college'],
  soko: ['marketplace'],
  benki: ['bank'],
  mafuta: ['fuel'],
  msikiti: ['place_of_worship'],
  kanisa: ['place_of_worship'],
  polisi: ['police'],
  hoteli: ['hotel', 'restaurant'],
  mgahawa: ['restaurant'],

  // Arabic (normalized)
  صيدليه: ['pharmacy'],
  مستشفي: ['hospital'],
  عياده: ['clinic', 'community_health_center'],
  مدرسه: ['school', 'kindergarten'],
  جامعه: ['university'],
  سوق: ['marketplace'],
  بنك: ['bank'],
  صراف: ['atm'],
  وقود: ['fuel'],
  بنزين: ['fuel'],
  مطعم: ['restaurant', 'fast_food'],
  مقهي: ['cafe'],
  فندق: ['hotel', 'guest_house', 'hostel'],
  مسجد: ['place_of_worship'],
  جامع: ['place_of_worship'],
  كنيسه: ['place_of_worship'],
  شرطه: ['police'],
  مخبز: ['bakery'],
  مطار: ['aerodrome', 'terminal'],
};

/** Target categories when the query word is a place type (singular or plural). */
export function categoriesFor(normalized: string): string[] {
  const word = normalized.replace(/(ies)$/i, 'y').replace(/s$/, '');
  return (
    CATEGORY_WORDS[normalized] ??
    CATEGORY_WORDS[normalized.replace(/s$/, '')] ??
    CATEGORY_WORDS[word] ??
    []
  );
}

/** Multilingual stopwords ignored during type extraction and token coverage. */
const STOPWORDS = new Set([
  // French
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
  // English
  'the',
  'of',
  'in',
  'at',
  'on',
  'near',
  'by',
  'and',
  'for',
  'to',
  // Portuguese
  'da',
  'do',
  'dos',
  'das',
  'na',
  'no',
  'nas',
  'nos',
  'em',
  'e',
  'para',
  // Swahili
  'ya',
  'wa',
  'kwa',
  'na',
  'katika',
  // Arabic
  'في',
  'من',
  'علي',
  'الي',
  'و',
]);

export function typeQuery(
  normalized: string,
): { word: string; categories: string[]; rest: string[] } | null {
  const tokens = queryTokens(normalized);
  const typeIndex = tokens.findIndex((t) => categoriesFor(t).length > 0);
  if (typeIndex === -1) return null;
  const rest = tokens.filter((t, i) => i !== typeIndex && !STOPWORDS.has(t));
  if (rest.some((t) => categoriesFor(t).length > 0)) return null;
  const word = tokens[typeIndex];
  return { word, categories: categoriesFor(word), rest };
}

export function tokenCoverage(nameSearch: string, normalized: string): number {
  const tokens = queryTokens(normalized).filter((t) => !STOPWORDS.has(t));
  if (tokens.length === 0) return 1;
  const name = nameSearch.trim();
  return tokens.filter((t) => name.includes(t)).length / tokens.length;
}

export type MatchKind = 'exact' | 'prefix' | 'word' | 'contains' | 'fuzzy';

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
  similarity: number;
  roadClass?: string;
  distanceMeters?: number | null;
  categoryHit?: boolean;
  coverage?: number;
}

export function score(input: ScoreInput): number {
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

/**
 * Computes accent- and case-insensitive match spans `{ offset, length }` in
 * the original `text` for autocomplete UI highlighting.
 */
export function computeMatchedSubstrings(
  text: string,
  query: string,
): Array<{ offset: number; length: number }> {
  const normalizedQuery = normalizeQuery(query);
  if (!text || !normalizedQuery) return [];

  let normText = '';
  const starts: number[] = [];
  const ends: number[] = [];

  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)!;
    const chLen = cp > 0xffff ? 2 : 1;
    const rawChar = text.slice(i, i + chLen);
    const normChar = rawChar
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(ARABIC_DIACRITICS_RE, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .toLowerCase()
      .replace(/[’`´]/g, "'");

    for (let k = 0; k < normChar.length; k++) {
      normText += normChar[k];
      starts.push(i);
      ends.push(i + chLen);
    }
    i += chLen;
  }

  const tokens = [
    normalizedQuery,
    ...queryTokens(normalizedQuery).filter((t) => !STOPWORDS.has(t)),
  ];
  const rawSpans: Array<{ offset: number; length: number }> = [];

  const fullIdx = normText.indexOf(normalizedQuery);
  if (fullIdx !== -1) {
    const start = starts[fullIdx];
    const end = ends[fullIdx + normalizedQuery.length - 1];
    rawSpans.push({ offset: start, length: end - start });
  } else {
    for (const token of tokens.slice(1)) {
      const idx = normText.indexOf(token);
      if (idx !== -1) {
        const start = starts[idx];
        const end = ends[idx + token.length - 1];
        rawSpans.push({ offset: start, length: end - start });
      }
    }
  }

  if (rawSpans.length === 0) return [];
  rawSpans.sort((a, b) => a.offset - b.offset);

  const merged: Array<{ offset: number; length: number }> = [rawSpans[0]];
  for (let i = 1; i < rawSpans.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = rawSpans[i];
    if (cur.offset <= prev.offset + prev.length) {
      const end = Math.max(prev.offset + prev.length, cur.offset + cur.length);
      prev.length = end - prev.offset;
    } else {
      merged.push(cur);
    }
  }
  return merged;
}
