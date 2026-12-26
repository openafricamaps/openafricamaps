/**
 * Pure zero-dependency implementation of Open Location Code (Google Plus Codes)
 * following the official specification (alphabet `23456789CFGHJMPQRVWX`).
 */

const SEPARATOR = '+';
const SEPARATOR_POSITION = 8;
const PADDING_CHARACTER = '0';
const CODE_ALPHABET = '23456789CFGHJMPQRVWX';
const ENCODING_BASE = CODE_ALPHABET.length; // 20
const LATITUDE_MAX = 90;
const LONGITUDE_MAX = 180;
const MAX_DIGIT_COUNT = 15;
const PAIR_CODE_LENGTH = 10;
const PAIR_FIRST_PLACE_VALUE = ENCODING_BASE ** 4;
const PAIR_PRECISION = ENCODING_BASE ** 3;
const PAIR_RESOLUTIONS = [20.0, 1.0, 0.05, 0.0025, 0.000125];
const GRID_CODE_LENGTH = MAX_DIGIT_COUNT - PAIR_CODE_LENGTH;
const GRID_COLUMNS = 4;
const GRID_ROWS = 5;
const GRID_LAT_FIRST_PLACE_VALUE = GRID_ROWS ** (GRID_CODE_LENGTH - 1);
const GRID_LNG_FIRST_PLACE_VALUE = GRID_COLUMNS ** (GRID_CODE_LENGTH - 1);
const FINAL_LAT_PRECISION = PAIR_PRECISION * GRID_ROWS ** GRID_CODE_LENGTH;
const FINAL_LNG_PRECISION = PAIR_PRECISION * GRID_COLUMNS ** GRID_CODE_LENGTH;
const MIN_TRIMMABLE_CODE_LEN = 6;

export interface PlusCodeArea {
  south: number;
  west: number;
  north: number;
  east: number;
  latitude: number;
  longitude: number;
  codeLength: number;
}

function clipLatitude(lat: number): number {
  return Math.min(LATITUDE_MAX, Math.max(-LATITUDE_MAX, lat));
}

function normalizeLongitude(lng: number): number {
  let result = lng;
  while (result < -LONGITUDE_MAX) result += 360;
  while (result >= LONGITUDE_MAX) result -= 360;
  return result;
}

function computeLatitudePrecision(codeLength: number): number {
  if (codeLength <= 10) {
    return 20 ** Math.floor(codeLength / -2 + 2);
  }
  return 20 ** -3 / GRID_ROWS ** (codeLength - 10);
}

export function isValidPlusCode(code: string): boolean {
  if (typeof code !== 'string' || code.length < 3) return false;
  const upper = code.trim().toUpperCase();
  const sepIndex = upper.indexOf(SEPARATOR);
  if (sepIndex === -1 || upper.indexOf(SEPARATOR, sepIndex + 1) !== -1) {
    return false;
  }
  if (sepIndex > SEPARATOR_POSITION || sepIndex % 2 === 1) return false;

  const afterSep = upper.length - sepIndex - 1;
  if (afterSep === 1) return false;

  if (upper.includes(PADDING_CHARACTER)) {
    if (sepIndex < SEPARATOR_POSITION) return false;
    if (upper.startsWith(PADDING_CHARACTER)) return false;
    if (afterSep > 0) return false;
    const padMatch = upper.match(new RegExp(`${PADDING_CHARACTER}+`, 'g'));
    if (!padMatch || padMatch.length > 1) return false;
    const padLen = padMatch[0].length;
    if (padLen % 2 === 1 || padLen > 6) return false;
    const firstPad = upper.indexOf(PADDING_CHARACTER);
    if (firstPad + padLen !== SEPARATOR_POSITION) return false;
  }

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    if (ch === SEPARATOR || ch === PADDING_CHARACTER) continue;
    if (!CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

export function isFullPlusCode(code: string): boolean {
  if (!isValidPlusCode(code)) return false;
  const upper = code.trim().toUpperCase();
  const sepIndex = upper.indexOf(SEPARATOR);
  if (sepIndex < SEPARATOR_POSITION) return false;
  const firstLatValue = CODE_ALPHABET.indexOf(upper[0]) * ENCODING_BASE;
  if (firstLatValue >= LATITUDE_MAX * 2) return false;
  if (upper.length > 1) {
    const firstLngValue = CODE_ALPHABET.indexOf(upper[1]) * ENCODING_BASE;
    if (firstLngValue >= LONGITUDE_MAX * 2) return false;
  }
  return true;
}

export function isShortPlusCode(code: string): boolean {
  if (!isValidPlusCode(code)) return false;
  const upper = code.trim().toUpperCase();
  const sepIndex = upper.indexOf(SEPARATOR);
  return sepIndex >= 0 && sepIndex < SEPARATOR_POSITION;
}

export function encodePlusCode(
  latitude: number,
  longitude: number,
  codeLength = PAIR_CODE_LENGTH,
): string {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Invalid coordinates for Plus Code encoding.');
  }
  if (
    codeLength < 2 ||
    (codeLength < PAIR_CODE_LENGTH && codeLength % 2 === 1)
  ) {
    throw new Error(`Invalid Plus Code length: ${codeLength}.`);
  }
  const targetLen = Math.min(codeLength, MAX_DIGIT_COUNT);
  let lat = clipLatitude(latitude);
  const lng = normalizeLongitude(longitude);
  if (lat === LATITUDE_MAX) {
    lat -= computeLatitudePrecision(targetLen);
  }

  let latVal = Math.floor(
    Math.round((lat + LATITUDE_MAX) * FINAL_LAT_PRECISION),
  );
  let lngVal = Math.floor(
    Math.round((lng + LONGITUDE_MAX) * FINAL_LNG_PRECISION),
  );

  const code: string[] = [];
  if (targetLen > PAIR_CODE_LENGTH) {
    for (let i = 0; i < GRID_CODE_LENGTH; i++) {
      const latDigit = latVal % GRID_ROWS;
      const lngDigit = lngVal % GRID_COLUMNS;
      const ndx = latDigit * GRID_COLUMNS + lngDigit;
      code.push(CODE_ALPHABET[ndx]);
      latVal = Math.floor(latVal / GRID_ROWS);
      lngVal = Math.floor(lngVal / GRID_COLUMNS);
    }
  } else {
    latVal = Math.floor(latVal / GRID_ROWS ** GRID_CODE_LENGTH);
    lngVal = Math.floor(lngVal / GRID_COLUMNS ** GRID_CODE_LENGTH);
  }

  for (let i = 0; i < PAIR_CODE_LENGTH / 2; i++) {
    code.push(CODE_ALPHABET[lngVal % ENCODING_BASE]);
    code.push(CODE_ALPHABET[latVal % ENCODING_BASE]);
    latVal = Math.floor(latVal / ENCODING_BASE);
    lngVal = Math.floor(lngVal / ENCODING_BASE);
  }

  let result = code.reverse().join('');
  result =
    result.slice(0, SEPARATOR_POSITION) +
    SEPARATOR +
    result.slice(SEPARATOR_POSITION);

  if (targetLen >= SEPARATOR_POSITION) {
    return result.slice(0, targetLen + 1);
  }
  return (
    result.slice(0, targetLen) +
    PADDING_CHARACTER.repeat(SEPARATOR_POSITION - targetLen) +
    SEPARATOR
  );
}

export function decodePlusCode(rawCode: string): PlusCodeArea {
  if (!isFullPlusCode(rawCode)) {
    throw new Error(`Invalid full Plus Code: "${rawCode}".`);
  }
  const clean = rawCode
    .trim()
    .toUpperCase()
    .replace(SEPARATOR, '')
    .replace(new RegExp(`${PADDING_CHARACTER}+`), '');

  let normalLat = -LATITUDE_MAX * PAIR_PRECISION;
  let normalLng = -LONGITUDE_MAX * PAIR_PRECISION;
  let extraLat = 0;
  let extraLng = 0;

  const pairDigits = Math.min(clean.length, PAIR_CODE_LENGTH);
  let pv = PAIR_FIRST_PLACE_VALUE;
  for (let i = 0; i < pairDigits; i += 2) {
    normalLat += CODE_ALPHABET.indexOf(clean[i]) * pv;
    normalLng += CODE_ALPHABET.indexOf(clean[i + 1]) * pv;
    if (i < pairDigits - 2) pv /= ENCODING_BASE;
  }

  let latPrecision = pv / PAIR_PRECISION;
  let lngPrecision = pv / PAIR_PRECISION;

  if (clean.length > PAIR_CODE_LENGTH) {
    let rowPv = GRID_LAT_FIRST_PLACE_VALUE;
    let colPv = GRID_LNG_FIRST_PLACE_VALUE;
    const gridDigits = Math.min(clean.length, MAX_DIGIT_COUNT);
    for (let i = PAIR_CODE_LENGTH; i < gridDigits; i++) {
      const digitVal = CODE_ALPHABET.indexOf(clean[i]);
      const row = Math.floor(digitVal / GRID_COLUMNS);
      const col = digitVal % GRID_COLUMNS;
      extraLat += row * rowPv;
      extraLng += col * colPv;
      if (i < gridDigits - 1) {
        rowPv /= GRID_ROWS;
        colPv /= GRID_COLUMNS;
      }
    }
    latPrecision = rowPv / FINAL_LAT_PRECISION;
    lngPrecision = colPv / FINAL_LNG_PRECISION;
  }

  const south = normalLat / PAIR_PRECISION + extraLat / FINAL_LAT_PRECISION;
  const west = normalLng / PAIR_PRECISION + extraLng / FINAL_LNG_PRECISION;
  const north = south + latPrecision;
  const east = west + lngPrecision;
  const codeLength = Math.min(clean.length, MAX_DIGIT_COUNT);

  return {
    south,
    west,
    north,
    east,
    latitude: Math.min((south + north) / 2, LATITUDE_MAX),
    longitude: Math.min((west + east) / 2, LONGITUDE_MAX),
    codeLength,
  };
}

export function shortenPlusCode(
  fullCode: string,
  refLatitude: number,
  refLongitude: number,
): string {
  if (!isFullPlusCode(fullCode)) {
    throw new Error(`Cannot shorten invalid full Plus Code: "${fullCode}".`);
  }
  const upper = fullCode.trim().toUpperCase();
  if (upper.includes(PADDING_CHARACTER)) return upper;

  const decoded = decodePlusCode(upper);
  if (decoded.codeLength < MIN_TRIMMABLE_CODE_LEN) return upper;

  const lat = clipLatitude(refLatitude);
  const lng = normalizeLongitude(refLongitude);
  const range = Math.max(
    Math.abs(decoded.latitude - lat),
    Math.abs(decoded.longitude - lng),
  );

  for (let i = PAIR_RESOLUTIONS.length - 2; i >= 1; i--) {
    if (range < PAIR_RESOLUTIONS[i] * 0.3) {
      return upper.slice((i + 1) * 2);
    }
  }
  return upper;
}

/**
 * The code people write next to a town name ("JXQW+MV, Bamako"): the four
 * digits of the region dropped, when the town is close enough to read it back.
 */
export function townPlusCode(
  fullCode: string,
  townLatitude: number,
  townLongitude: number,
): string {
  const shortest = shortenPlusCode(fullCode, townLatitude, townLongitude);
  return shortest.length === fullCode.length ? fullCode : fullCode.slice(4);
}

export function recoverNearestPlusCode(
  shortCode: string,
  refLatitude: number,
  refLongitude: number,
): string {
  if (!isShortPlusCode(shortCode)) {
    if (isFullPlusCode(shortCode)) return shortCode.trim().toUpperCase();
    throw new Error(`Invalid short Plus Code: "${shortCode}".`);
  }
  const upper = shortCode.trim().toUpperCase();
  const lat = clipLatitude(refLatitude);
  const lng = normalizeLongitude(refLongitude);
  const paddingLength = SEPARATOR_POSITION - upper.indexOf(SEPARATOR);
  const resolution = 20 ** (2 - paddingLength / 2);
  const halfResolution = resolution / 2.0;

  const refFull = encodePlusCode(lat, lng);
  const codeArea = decodePlusCode(refFull.slice(0, paddingLength) + upper);

  let centerLat = codeArea.latitude;
  let centerLng = codeArea.longitude;
  if (
    lat + halfResolution < centerLat &&
    centerLat - resolution >= -LATITUDE_MAX
  ) {
    centerLat -= resolution;
  } else if (
    lat - halfResolution > centerLat &&
    centerLat + resolution <= LATITUDE_MAX
  ) {
    centerLat += resolution;
  }
  if (lng + halfResolution < centerLng) {
    centerLng -= resolution;
  } else if (lng - halfResolution > centerLng) {
    centerLng += resolution;
  }
  return encodePlusCode(centerLat, centerLng, codeArea.codeLength);
}
