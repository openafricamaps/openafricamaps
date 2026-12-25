import type { GeocodingService } from '../geocoding/geocoding.service';
import type { PublicGeoService } from '../public-geo.service';
import { addressParts, nameSimilarity } from './address-parts';
import { AddressValidationService } from './address-validation.service';

const BAMAKO = { latitude: 12.6493, longitude: -8.0003 };
/** Same name, 190 km away. */
const NAMESAKE = { latitude: 12.9777, longitude: -9.7324 };
const BADALA = { latitude: 12.6189, longitude: -7.9933 };

const TERRITORY = [
  { type: 'admin_area', name: 'Bamako', location: BAMAKO },
  { type: 'locality', name: 'Bamako', location: BAMAKO },
  { type: 'locality', name: 'Badalabougou', location: NAMESAKE },
  { type: 'locality', name: 'Badalabougou', location: BADALA },
  { type: 'locality', name: 'Hamdallaye', location: BAMAKO },
];
const STREETS = [
  {
    providerId: 'street:rue 145',
    displayName: 'Rue 145, Bozola, Bamako',
    ...BAMAKO,
  },
  {
    providerId: 'street:rue 14',
    displayName: 'Rue 14, Badalabougou Est, Bamako',
    latitude: 12.6254,
    longitude: -7.9867,
  },
  {
    providerId: 'place:1',
    displayName: 'Grande Mosquée, Bagadadji, Bamako',
    latitude: 12.6469,
    longitude: -7.993,
  },
];

const service = new AddressValidationService(
  {
    listCountries: () => Promise.resolve([{ code: 'ML', name: 'Mali' }]),
    forwardGeocode: () => Promise.resolve(TERRITORY),
    reverseGeocode: () => Promise.resolve({ humanAddress: 'ici' }),
  } as unknown as PublicGeoService,
  {
    searchOrEmpty: () => Promise.resolve(STREETS),
  } as unknown as GeocodingService,
);
const statuses = (parts: Array<{ text: string; status: string }>) =>
  Object.fromEntries(parts.map(({ text, status }) => [text, status]));

describe('addressParts', () => {
  it('names the kind of each piece', () => {
    const kinds = addressParts(
      'derrière la grande mosquée, Rue 14 porte 256, Badalabougou, JXQW+MV Bamako',
    ).map(({ lookup, type }) => [lookup, type]);
    expect(kinds).toEqual([
      ['grande mosquée', 'landmark'],
      ['Rue 14', 'street'],
      ['porte 256', 'detail'],
      ['Badalabougou', 'unknown'],
      ['JXQW+MV', 'plus_code'],
      ['Bamako', 'unknown'],
    ]);
  });
});

describe('nameSimilarity', () => {
  it.each([
    ['ségou', 'Segou', 1],
    ['Kalabancoura', 'Kalaban Coura', 1],
    ['Rue 14', 'Rue 145', 0],
  ])('%s and %s: %d', (written, found, expected) => {
    expect(nameSimilarity(written, found)).toBe(expected);
  });

  it('accepts a misspelling and refuses another name', () => {
    expect(nameSimilarity('badalabugu', 'Badalabougou')).toBeGreaterThan(0.7);
    expect(nameSimilarity('Sogoniko', 'Sikasso')).toBeLessThan(0.7);
  });
});

describe('AddressValidationService', () => {
  it('confirms an address, and picks the namesake inside the town', async () => {
    const result = await service.validate({
      address: 'Rue 14, Badalabougou, Bamako, Mali',
    });
    expect(result).toMatchObject({
      verdict: 'CONFIRMED',
      precision: 'street',
      location: { latitude: 12.6254, longitude: -7.9867 },
      suggestedAddress: 'Rue 14, Badalabougou, Bamako, Mali',
      confirmedParts: 4,
      checkedParts: 4,
    });
    expect(result.parts[1].location).toEqual(BADALA);
  });

  it('corrects a spelling and asks to confirm it', async () => {
    const result = await service.validate({
      address: 'Rue 14 porte 256, badalabugu, Bamako',
    });
    expect(result.verdict).toBe('TO_CONFIRM');
    expect(result.suggestedAddress).toBe(
      'Rue 14, porte 256, Badalabougou, Bamako',
    );
    expect(statuses(result.parts)).toEqual({
      'Rue 14': 'CONFIRMED',
      'porte 256': 'NOT_CHECKED',
      badalabugu: 'CORRECTED',
      Bamako: 'CONFIRMED',
    });
  });

  it('says when a name alone is not enough', async () => {
    const alone = await service.validate({ address: 'Badalabougou' });
    expect([alone.verdict, alone.parts[0].status]).toEqual([
      'TO_CONFIRM',
      'AMBIGUOUS',
    ]);
    const near = await service.validate({
      address: 'Badalabougou',
      near: BAMAKO,
    });
    expect([near.verdict, near.location]).toEqual(['CONFIRMED', BADALA]);
  });

  it('keeps what it found when a piece is unknown', async () => {
    const result = await service.validate({
      address: 'Rue 999, Hamdallaye ACI 2000, Bamako',
    });
    expect(result).toMatchObject({
      verdict: 'TO_CONFIRM',
      precision: 'locality',
      suggestedAddress: 'Hamdallaye, Bamako',
    });
    expect(result.parts[0].status).toBe('NOT_FOUND');
  });

  it('reads a short Plus Code from the town', async () => {
    const result = await service.validate({ address: 'JXQW+MV Bamako' });
    expect(result.precision).toBe('plus_code');
    expect(result.location?.latitude).toBeCloseTo(12.6392, 3);
  });

  it('finds nothing in a random text', async () => {
    expect(await service.validate({ address: 'xqzwk' })).toMatchObject({
      verdict: 'NOT_FOUND',
      location: null,
      place: null,
      suggestedAddress: null,
    });
  });
});
