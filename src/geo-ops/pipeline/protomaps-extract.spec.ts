import {
  BBOX_MARGIN_DEGREES,
  coveringBbox,
  pickBuild,
  protomapsUrls,
  samePlan,
} from './protomaps-extract';

describe('coveringBbox', () => {
  it('surrounds one country extent with the requested margin', () => {
    expect(coveringBbox([[-12, 10, 4, 25]], 0.5)).toEqual([
      -12.5, 9.5, 4.5, 25.5,
    ]);
  });

  it('combines multiple countries into one enclosing rectangle', () => {
    // Mali + Senegal
    expect(
      coveringBbox(
        [
          [-12.24, 10.16, 4.24, 25.0],
          [-17.54, 12.31, -11.35, 16.69],
        ],
        BBOX_MARGIN_DEGREES,
      ),
    ).toEqual([-18.04, 9.66, 4.74, 25.5]);
  });

  it('clamps to longitude [-180, 180] and Web Mercator latitude', () => {
    expect(coveringBbox([[-179.8, -84.9, 179.8, 84.9]], 1)).toEqual([
      -180, -85.0511, 180, 85.0511,
    ]);
  });

  it('refuses an empty list', () => {
    expect(() => coveringBbox([], 0.5)).toThrow(/no extent/);
  });
});

describe('pickBuild', () => {
  it('picks the newest 4.x daily build regardless of array order', () => {
    expect(
      pickBuild([
        { key: '20261114.pmtiles', version: '4.15.2' },
        { key: '20261116.pmtiles', version: '4.15.2' },
        { key: '20261115.pmtiles', version: '4.15.1' },
      ]),
    ).toEqual({ key: '20261116.pmtiles', version: '4.15.2' });
  });

  it('refuses an incompatible major schema version', () => {
    expect(() =>
      pickBuild([{ key: '20261116.pmtiles', version: '5.0.0' }]),
    ).toThrow(/schema 5\.0\.0.*reads 4\.x only/);
    expect(() =>
      pickBuild([{ key: '20261116.pmtiles', version: '3.12.0' }]),
    ).toThrow(/schema 3\.12\.0/);
  });

  it('refuses malformed or empty build lists', () => {
    expect(() => pickBuild({})).toThrow(/not an array/);
    expect(() => pickBuild([])).toThrow(/empty/);
    expect(() =>
      pickBuild([{ key: 'latest.pmtiles', version: '4.15.2' }]),
    ).toThrow(/empty/);
  });
});

describe('protomapsUrls', () => {
  it('defaults to Protomaps public endpoints and allows overrides', () => {
    expect(protomapsUrls({})).toEqual({
      builds: 'https://build-metadata.protomaps.dev/builds.json',
      files: 'https://build.protomaps.com',
    });
    expect(
      protomapsUrls({
        OAM_PROTOMAPS_BUILDS_URL: 'https://mirror.example.org/builds.json',
        OAM_PROTOMAPS_FILES_URL: 'https://mirror.example.org/files///',
      }),
    ).toEqual({
      builds: 'https://mirror.example.org/builds.json',
      files: 'https://mirror.example.org/files',
    });
  });
});

describe('samePlan', () => {
  const plan = {
    build: { key: '20261116.pmtiles', version: '4.15.2' },
    url: 'https://build.protomaps.com/20261116.pmtiles',
    bbox: [-12.5, 9.5, 4.5, 25.5] as [number, number, number, number],
  };

  it('matches only when both the build and rectangle are identical', () => {
    expect(
      samePlan(plan, {
        source: { build: '20261116.pmtiles' },
        bbox: [-12.5, 9.5, 4.5, 25.5],
      }),
    ).toBe(true);
    expect(
      samePlan(plan, {
        source: { build: '20261115.pmtiles' },
        bbox: [-12.5, 9.5, 4.5, 25.5],
      }),
    ).toBe(false);
    expect(
      samePlan(plan, {
        source: { build: '20261116.pmtiles' },
        bbox: [-18.04, 9.5, 4.5, 25.5],
      }),
    ).toBe(false);
    expect(samePlan(plan, null)).toBe(false);
  });
});
