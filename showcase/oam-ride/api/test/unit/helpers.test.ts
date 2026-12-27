import { describe, expect, it } from 'vitest';
import { readEwkb } from '../../src/db/geo-types.js';
import { addDays, dayIn, hourIn, mondayOf } from '../../src/domain/local-time.js';
import { normalizePhone } from '../../src/domain/phone.js';
import { chunk, lengthOf, metersBetween, thin, type Fix } from '../../src/domain/track.js';

describe('normalizePhone', () => {
  it.each([
    ['76 12 34 56', '+22376123456'],
    ['0022376123456', '+22376123456'],
    ['+223 76-12-34-56', '+22376123456'],
    ['+33 6 12 34 56 78', '+33612345678'],
  ])('%s devient %s', (raw, expected) => expect(normalizePhone(raw)).toBe(expected));

  it.each(['7612345', '+223761234', '16123456', 'bonjour', ''])('refuse « %s »', (raw) =>
    expect(normalizePhone(raw)).toBeNull(),
  );
});

describe('dates locales', () => {
  it('suit le fuseau, pas la machine', () => {
    const at = new Date('2026-12-26T23:30:00Z');
    expect(hourIn('Africa/Bamako', at)).toBe(23);
    expect(dayIn('Africa/Bamako', at)).toBe('2026-12-26');
    expect(dayIn('Africa/Nairobi', at)).toBe('2026-12-27');
  });

  it('fait commencer la semaine le lundi', () => {
    expect(mondayOf('2026-12-26')).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(mondayOf('2026-12-28')).toBe('2026-12-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('trace', () => {
  const fix = (latitude: number, accuracy: number | null = 8): Fix => ({
    latitude,
    longitude: -8,
    at: 0,
    accuracy,
  });

  it('ignore les arrêts et les positions imprécises, mais garde la fin', () => {
    const track = [fix(12.6), fix(12.60001), fix(12.7, 500), fix(12.601), fix(12.60105)];
    expect(thin(track).map((one) => one.latitude)).toEqual([12.6, 12.601, 12.60105]);
  });

  it('coupe en morceaux qui se rejoignent', () => {
    expect(chunk([1, 2, 3, 4, 5], 3)).toEqual([
      [1, 2, 3],
      [3, 4, 5],
    ]);
    expect(chunk([1, 2, 3, 4], 3)).toEqual([
      [1, 2, 3],
      [3, 4],
    ]);
  });

  it('mesure en mètres', () => {
    const a = { latitude: 12.6, longitude: -8 };
    const b = { latitude: 12.61, longitude: -8 };
    expect(metersBetween(a, b)).toBeCloseTo(1_112, 0);
    expect(lengthOf([a, b, a])).toBeCloseTo(2_224, 0);
  });
});

it('relit la géométrie de PostGIS', () => {
  // select 'SRID=4326;POINT(-8 12.5)'::geography
  expect(readEwkb('0101000020E610000000000000000020C00000000000002940')).toEqual([[-8, 12.5]]);
});
