import { normalizeQuery, typeQuery } from '../geocoding/local/local-query';

/** What a piece of a written address stands for. */
export type AddressPartType =
  | 'plus_code'
  | 'street'
  | 'landmark'
  | 'locality'
  | 'area'
  | 'country'
  /** Door, villa or flat number: kept as written, no map knows it. */
  | 'detail'
  | 'unknown';

export interface AddressPart {
  text: string;
  /** Text to look up: without "near", "behind", "opposite"… */
  lookup: string;
  type: AddressPartType;
}

const MAX_PARTS = 8;
const PLUS_CODE =
  /(?:^|\s)([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,7})(?=\s|$)/i;
const DETAIL =
  /(?:^|\s)((?:porte|villa|lot|logement|appartement|appt|apt|bureau|door|flat|house|n°|no\.)\s*[a-z]?\d+[a-z]?)(?=\s|$)/i;
const STREET =
  /^(rue|ruelle|avenue|av|ave|boulevard|bd|blvd|route|rn|voie|street|road|rua|avenida|estrada)\b/;
/** Many addresses start from a landmark: "behind the big mosque". */
const RELATIVE =
  /^(?:non loin|à côté|a cote|à coté|en face|au dos|près|pres|juste derrière|derrière|derriere|devant|vers|face|near|next to|behind|opposite|in front)(?:\s+(?:de|du|des|d'|à|a|au|aux|of|to))?\s*(?:la\s+|le\s+|les\s+|l'|the\s+)?/i;

/** Cuts a written address into pieces, in the order they were written. */
export function addressParts(address: string): AddressPart[] {
  return address
    .replace(/[’`]/g, "'")
    .split(/[,;\n]+/)
    .flatMap(isolateCodes)
    .map((text) => text.replace(/\s+/g, ' ').trim())
    .filter((text) => text !== '')
    .slice(0, MAX_PARTS)
    .map(classify);
}

/** "Rue 14 porte 256" and "9X4H+2Q Bamako" each hold two pieces. */
function isolateCodes(text: string): string[] {
  for (const pattern of [PLUS_CODE, DETAIL]) {
    const found = pattern.exec(text);
    if (found) {
      const start = found.index + found[0].indexOf(found[1]);
      return [
        text.slice(0, start),
        found[1],
        text.slice(start + found[1].length),
      ];
    }
  }
  return [text];
}

function classify(text: string): AddressPart {
  if (PLUS_CODE.test(text)) {
    return { text, lookup: text.toUpperCase(), type: 'plus_code' };
  }
  if (DETAIL.test(text)) return { text, lookup: text, type: 'detail' };

  const lookup = text.replace(RELATIVE, '') || text;
  const normalized = normalizeQuery(lookup);
  if (STREET.test(normalized)) return { text, lookup, type: 'street' };
  if (lookup !== text || typeQuery(normalized) !== null) {
    return { text, lookup, type: 'landmark' };
  }
  return { text, lookup, type: 'unknown' };
}

/**
 * 0 to 1: how close a name found is to the one written. Numbers never differ
 * by "a letter": street 145 is not a misspelt street 14.
 */
export function nameSimilarity(written: string, found: string): number {
  const [a, b] = [written, found].map(normalizeQuery);
  const contained = containedShare(a, b);
  if (contained > 0) return 0.7 + 0.2 * contained;
  const digits = (value: string) => (value.match(/\d+/g) ?? []).join(' ');
  if (digits(a) !== digits(b)) return 0;
  const [x, y] = [a, b].map((value) => value.replace(/[\s'-]/g, ''));
  const longest = Math.max(x.length, y.length);
  return longest === 0 ? 0 : 1 - editDistance(x, y) / longest;
}

/** "Hamdallaye ACI 2000" says more than the map, but holds "Hamdallaye". */
function containedShare(written: string, found: string): number {
  if (written === found || found.length < 5) return 0;
  return ` ${written} `.includes(` ${found} `)
    ? found.length / written.length
    : 0;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        previous[j] + 1,
        row[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = row;
  }
  return previous[b.length];
}
