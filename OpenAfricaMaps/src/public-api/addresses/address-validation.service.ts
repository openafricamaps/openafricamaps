import { Injectable } from '@nestjs/common';
import type { LatLng } from '../coordinates';
import { GeocodingService } from '../geocoding/geocoding.service';
import { normalizeQuery } from '../geocoding/local/local-query';
import {
  decodePlusCode,
  isFullPlusCode,
  isValidPlusCode,
  recoverNearestPlusCode,
} from '../geocoding/plus-code';
import { PublicApiError } from '../public-api.errors';
import { PublicGeoService } from '../public-geo.service';
import { flatDistanceMeters } from '../routing/route-geometry';
import {
  addressParts,
  nameSimilarity,
  type AddressPart,
  type AddressPartType,
} from './address-parts';

/** Below, a name found is another name rather than a misspelling. */
const MIN_SIMILARITY = 0.7;
/** Namesakes further apart than this are different places. */
const SAME_PLACE_METERS = 5_000;
/** How far a piece may lie from the wider one written after it. */
const REACH_METERS: Record<'street' | 'landmark' | 'place', number> = {
  street: 12_000,
  landmark: 12_000,
  place: 40_000,
};

export type AddressVerdict = 'CONFIRMED' | 'TO_CONFIRM' | 'NOT_FOUND';
export type AddressPartStatus =
  | 'CONFIRMED'
  /** Found under a slightly different spelling, given in `name`. */
  | 'CORRECTED'
  /** Several places bear this name and nothing written tells them apart. */
  | 'AMBIGUOUS'
  | 'NOT_FOUND'
  /** Kept as written: door and flat numbers are on no map. */
  | 'NOT_CHECKED';

export interface CheckedPart {
  text: string;
  type: AddressPartType;
  status: AddressPartStatus;
  /** Name on the map. */
  name: string | null;
  location: LatLng | null;
}

export interface ValidateAddressParams {
  address: string;
  countryCode?: string;
  near?: LatLng | null;
}

export interface AddressValidation {
  verdict: AddressVerdict;
  /** What the position is: a street is less precise than a landmark. */
  precision: AddressPartType | null;
  /** Pieces recognised, out of those that could be. */
  confirmedParts: number;
  checkedParts: number;
  suggestedAddress: string | null;
  location: LatLng | null;
  place: Awaited<ReturnType<PublicGeoService['reverseGeocode']>> | null;
  parts: CheckedPart[];
}

interface Found {
  type: AddressPartType;
  name: string;
  location: LatLng;
}
type Candidate = Found & { similarity: number };

/** From the most precise to the widest. */
const PRECISION: AddressPartType[] = [
  'plus_code',
  'landmark',
  'street',
  'locality',
  'area',
  'country',
];

/**
 * Says whether a written address can be found, and proposes a clean version.
 *
 * Pieces are read from the widest to the most precise: "Rue 14" means nothing
 * alone, and "Badalabougou" is the name of a dozen villages. Each piece found
 * narrows where the next one is looked for.
 */
@Injectable()
export class AddressValidationService {
  constructor(
    private readonly geo: PublicGeoService,
    private readonly geocoding: GeocodingService,
  ) {}

  async validate(params: ValidateAddressParams): Promise<AddressValidation> {
    const parts = addressParts(params.address);
    const checked = new Array<CheckedPart>(parts.length);
    let countryCode = params.countryCode;
    let anchor: LatLng | null = params.near ?? null;
    /** `near` is a hint, not something the address says. */
    let anchored = false;

    const codes: number[] = [];
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i];
      if (part.type === 'detail') {
        checked[i] = result(part, 'NOT_CHECKED');
        continue;
      }
      if (part.type === 'plus_code') {
        codes.push(i);
        continue;
      }
      const country = await this.countryNamed(part.lookup);
      if (country && parts.length > 1) {
        countryCode ??= country.code;
        checked[i] = {
          ...result(part, 'CONFIRMED', country.name),
          type: 'country',
        };
        continue;
      }

      const found = await this.find(part, countryCode, anchor);
      const reach =
        REACH_METERS[
          part.type === 'street' || part.type === 'landmark'
            ? part.type
            : 'place'
        ];
      const from = anchor;
      const near =
        anchored && from
          ? found.filter((c) => distanceMeters(c.location, from) <= reach)
          : found;
      const best = near[0];
      if (!best) {
        checked[i] = result(part, 'NOT_FOUND');
        continue;
      }
      const namesakes = near.filter(
        (c) =>
          c.similarity === best.similarity &&
          distanceMeters(c.location, best.location) > SAME_PLACE_METERS,
      );
      const isTown = near.some(
        (c) => c.type === 'area' && c.similarity === best.similarity,
      );
      const ambiguous = !anchor && !isTown && namesakes.length > 0;
      checked[i] = {
        text: part.text,
        type: best.type,
        status: ambiguous
          ? 'AMBIGUOUS'
          : best.similarity === 1
            ? 'CONFIRMED'
            : 'CORRECTED',
        name: best.name,
        location: best.location,
      };
      if (!ambiguous) {
        anchor = best.location;
        anchored = true;
      }
    }
    // Last: a short code is read from the town around it.
    for (const i of codes) checked[i] = checkPlusCode(parts[i], anchor);

    return this.conclude(checked);
  }

  private async conclude(parts: CheckedPart[]): Promise<AddressValidation> {
    const located = PRECISION.flatMap((type) =>
      parts.filter((part) => part.type === type && part.location),
    )[0];
    const read = parts.filter(({ status }) => status !== 'NOT_CHECKED');
    const location = located?.location ?? null;

    let verdict: AddressVerdict = 'NOT_FOUND';
    if (location) {
      verdict = read.every(({ status }) => status === 'CONFIRMED')
        ? 'CONFIRMED'
        : 'TO_CONFIRM';
    }

    const kept = parts.filter(({ status }) => status !== 'NOT_FOUND');
    return {
      verdict,
      precision: located?.type ?? null,
      confirmedParts: read.filter(({ status }) => status === 'CONFIRMED')
        .length,
      checkedParts: read.length,
      suggestedAddress: location
        ? kept.map(({ name, text }) => name ?? text).join(', ')
        : null,
      location,
      place: location ? await this.placeAt(location) : null,
      parts,
    };
  }

  private async find(
    part: AddressPart,
    countryCode: string | undefined,
    anchor: LatLng | null,
  ): Promise<Candidate[]> {
    const streets = async (): Promise<Found[]> => {
      const rows = await this.geocoding.searchOrEmpty(part.lookup, {
        limit: 10,
        bias: anchor ?? undefined,
        countryCodes: countryCode ? [countryCode.toLowerCase()] : null,
      });
      return rows.map((row) => ({
        type: row.providerId?.startsWith('street:') ? 'street' : 'landmark',
        name: row.displayName.split(',')[0].trim(),
        location: { latitude: row.latitude, longitude: row.longitude },
      }));
    };
    const territory = async (): Promise<Found[]> => {
      const rows = await this.geo.forwardGeocode({
        query: part.lookup,
        countryCode,
        limit: 20,
        bias: anchor,
      });
      return rows.flatMap(({ type, name, location }): Found[] =>
        location && type !== 'country'
          ? [
              {
                type: type === 'locality' ? 'locality' : 'area',
                name,
                location,
              },
            ]
          : [],
      );
    };

    const sources =
      part.type === 'unknown' ? [territory, streets] : [streets, territory];
    for (const source of sources) {
      const candidates = (await source())
        .map((row) => ({
          ...row,
          similarity: nameSimilarity(part.lookup, row.name),
        }))
        .filter(({ similarity }) => similarity >= MIN_SIMILARITY)
        .sort(
          (a, b) =>
            b.similarity - a.similarity ||
            // The town rather than the region of the same name.
            Number(a.type === 'area') - Number(b.type === 'area') ||
            (anchor
              ? distanceMeters(a.location, anchor) -
                distanceMeters(b.location, anchor)
              : 0),
        );
      if (candidates.length > 0) return preferTown(candidates, anchor);
    }
    return [];
  }

  private async countryNamed(text: string) {
    const wanted = normalizeQuery(text);
    const countries = await this.geo.listCountries();
    return countries.find(({ name }) => normalizeQuery(name) === wanted);
  }

  private async placeAt(location: LatLng) {
    try {
      return await this.geo.reverseGeocode(location);
    } catch (error) {
      // A Plus Code works everywhere, even outside the installed countries.
      if (error instanceof PublicApiError) return null;
      throw error;
    }
  }
}

function distanceMeters(a: LatLng, b: LatLng): number {
  return flatDistanceMeters(a.latitude, a.longitude, b.latitude, b.longitude);
}

/** Without a hint, "Ségou" is the town at the heart of the area so named. */
function preferTown(
  candidates: Candidate[],
  anchor: LatLng | null,
): Candidate[] {
  const best = candidates[0];
  const area = candidates.find(
    (c) => c.type === 'area' && c.similarity === best.similarity,
  );
  if (anchor || !area) return candidates;
  const town = candidates
    .filter((c) => c.type === 'locality' && c.similarity === best.similarity)
    .sort(
      (a, b) =>
        distanceMeters(a.location, area.location) -
        distanceMeters(b.location, area.location),
    )[0];
  return town
    ? [town, ...candidates.filter((c) => c !== town)]
    : [area, ...candidates.filter((c) => c !== area)];
}

function checkPlusCode(part: AddressPart, anchor: LatLng | null): CheckedPart {
  const code = isFullPlusCode(part.lookup)
    ? part.lookup
    : anchor && isValidPlusCode(part.lookup)
      ? recoverNearestPlusCode(part.lookup, anchor.latitude, anchor.longitude)
      : null;
  if (!code) return result(part, 'NOT_FOUND');
  const { latitude, longitude } = decodePlusCode(code);
  return {
    ...result(part, 'CONFIRMED', code),
    location: { latitude, longitude },
  };
}

function result(
  part: AddressPart,
  status: AddressPartStatus,
  name: string | null = null,
): CheckedPart {
  return { text: part.text, type: part.type, status, name, location: null };
}
