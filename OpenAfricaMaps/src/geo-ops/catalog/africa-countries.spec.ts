import { AFRICAN_COUNTRIES, africanCountry } from './africa-countries';
import { extractFileName, regionOf } from '../../sync/pbf/extract';

describe('African catalogue', () => {
  it('lists the 54 countries once each', () => {
    const codes = AFRICAN_COUNTRIES.map((c) => c.code);
    expect(codes).toHaveLength(54);
    expect(new Set(codes).size).toBe(54);
    expect(new Set(AFRICAN_COUNTRIES.map((c) => c.iso3)).size).toBe(54);
  });

  it('uses Geofabrik paths under africa/', () => {
    for (const country of AFRICAN_COUNTRIES) {
      expect(country.geofabrik).toMatch(/^africa\/[a-z-]+$/);
    }
  });

  it('provides valid locale, driveSide, region and timezone for every country', () => {
    const lhd = AFRICAN_COUNTRIES.filter((c) => c.driveSide === 'left');
    expect(lhd).toHaveLength(14);
    for (const country of AFRICAN_COUNTRIES) {
      expect(['fr', 'en', 'ar', 'pt', 'sw']).toContain(country.defaultLocale);
      expect(['left', 'right']).toContain(country.driveSide);
      expect(['north', 'west', 'central', 'east', 'southern']).toContain(
        country.region,
      );
      expect(country.timezone).toMatch(/^[A-Za-z]+\/[A-Za-z_-]+$/);
    }
  });

  it('finds a country by code, in any case', () => {
    expect(africanCountry('ci')?.geofabrik).toBe('africa/ivory-coast');
    expect(africanCountry('XX')).toBeNull();
  });

  it('shares one extract between Senegal and The Gambia', () => {
    expect(regionOf({ code: 'SN', osmRegion: null })).toBe(
      regionOf({ code: 'GM', osmRegion: null }),
    );
    expect(extractFileName('africa/senegal-and-gambia')).toBe(
      'senegal-and-gambia-latest.osm.pbf',
    );
  });

  it('prefers an explicit region path over the catalogue', () => {
    expect(regionOf({ code: 'ML', osmRegion: 'africa/mali' })).toBe(
      'africa/mali',
    );
    expect(regionOf({ code: 'ML', osmRegion: 'mali' })).toBe('africa/mali');
    expect(() => regionOf({ code: 'FR', osmRegion: null })).toThrow(/FR/);
  });
});
