import { enabledProfiles } from '../geo-ops/routing/osrm-datasets';
import { newVersion, versionsToPrune } from './versioned-dir';

describe('enabledProfiles', () => {
  it('builds every profile by default', () => {
    expect(enabledProfiles(undefined)).toEqual([
      'car',
      'moto',
      'tricycle',
      'truck',
    ]);
    expect(enabledProfiles(' ')).toEqual(['car', 'moto', 'tricycle', 'truck']);
  });

  it('accepts a subset, case-insensitively', () => {
    expect(enabledProfiles('Car, moto')).toEqual(['car', 'moto']);
  });

  it('refuses an unknown profile rather than skipping it', () => {
    expect(() => enabledProfiles('car,bike')).toThrow(/bike/);
  });
});

describe('newVersion', () => {
  it('is a sortable UTC timestamp', () => {
    expect(newVersion(new Date('2026-11-16T02:15:09.123Z'))).toBe(
      '20261116T021509Z',
    );
  });
});

describe('versionsToPrune', () => {
  it('keeps the newest versions and always the served one', () => {
    const versions = [
      '20261101T0Z',
      '20261108T0Z',
      '20261115T0Z',
      '20261116T0Z',
    ];
    expect(versionsToPrune(versions, '20261116T0Z', 2)).toEqual([
      '20261108T0Z',
      '20261101T0Z',
    ]);
    // An old version still being served is never deleted.
    expect(versionsToPrune(versions, '20261101T0Z', 2)).toEqual([
      '20261108T0Z',
    ]);
  });
});
