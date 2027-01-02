import {
  formatBoundaries,
  mergeBoundaries,
  parseBoundaries,
} from './boundary-file';

const SQUARE = [
  [
    [-8, 12],
    [-7, 12],
    [-7, 13],
    [-8, 12],
  ],
];

const geojson = (
  areas: Array<Record<string, unknown>>,
  geometry: unknown = { type: 'Polygon', coordinates: SQUARE },
) =>
  JSON.stringify({
    type: 'FeatureCollection',
    features: areas.map((properties) => ({
      type: 'Feature',
      properties,
      geometry,
    })),
  });

describe('Boundaries read from a GeoJSON file', () => {
  it('reads a file that only gives the names', () => {
    const { areas } = mergeBoundaries([
      parseBoundaries(geojson([{ name: 'Ségou' }, { nom: 'Kayes' }])),
    ]);
    expect(areas).toMatchObject([
      { level: 1, code: 'segou', name: 'Ségou', parent: null },
      { level: 1, code: 'kayes', name: 'Kayes', parent: null },
    ]);
    expect(JSON.parse(areas[0].geojson)).toEqual({
      type: 'MultiPolygon',
      coordinates: [SQUARE],
    });
  });

  it('reads the official files, old and new, and those of geoBoundaries', () => {
    const level = (properties: Record<string, unknown>) =>
      parseBoundaries(geojson([properties])).areas[0];

    expect(
      level({
        ADM1_FR: 'Kayes',
        ADM1_PCODE: 'ML01',
        ADM2_FR: 'Bafoulabé',
        ADM2_PCODE: 'ML0101',
      }),
    ).toMatchObject({
      level: 2,
      code: 'ML0101',
      parent: 'ML01',
      name: 'Bafoulabé',
    });
    expect(
      level({ adm1_name: 'Kayes', adm1_pcode: 'ML01', adm0_pcode: 'ML' }),
    ).toMatchObject({ level: 1, code: 'ML01', parent: null, name: 'Kayes' });
    expect(
      level({ shapeName: 'Kati', shapeID: 'MLI-1', shapeType: 'ADM2' }),
    ).toMatchObject({ level: 2, code: 'MLI-1', name: 'Kati' });
  });

  it('puts one file by level together', () => {
    const { areas } = mergeBoundaries([
      parseBoundaries(geojson([{ name: 'Kayes' }]), 1),
      parseBoundaries(geojson([{ name: 'Kayes' }, { name: 'Kayes' }]), 2),
    ]);
    expect(areas.map((a) => `${a.level} ${a.code}`)).toEqual([
      '1 kayes',
      '2 kayes',
      '2 kayes-2',
    ]);
  });

  it('gives back what it wrote', () => {
    const text = JSON.stringify({
      type: 'FeatureCollection',
      openafricamaps: { country: 'ML', attribution: 'IGM' },
      features: [
        {
          properties: { level: 0, name: 'Mali' },
          geometry: { type: 'Polygon', coordinates: SQUARE },
        },
        {
          properties: {
            level: 1,
            code: 'ML09',
            name: 'Bamako',
            localType: 'District',
            names: { bm: 'Bamakɔ' },
          },
          geometry: { type: 'MultiPolygon', coordinates: [SQUARE] },
        },
      ],
    });
    const first = mergeBoundaries([parseBoundaries(text)]);
    expect(first.outline).not.toBeNull();
    expect(first.areas[0]).toMatchObject({
      localType: 'District',
      names: [{ lang: 'bm', name: 'Bamakɔ' }],
    });
    expect(mergeBoundaries([parseBoundaries(formatBoundaries(first))])).toEqual(
      first,
    );
  });

  it.each([
    ['not JSON', 'nom;region', 'not a GeoJSON file'],
    ['another JSON', '{"regions":[]}', 'no "features"'],
    ['no name', geojson([{ REGION: 'Kayes' }]), 'Its fields are: region'],
    [
      'a point',
      geojson([{ name: 'Kayes' }], { type: 'Point', coordinates: [-8, 12] }),
      'Kayes is not an area (Point)',
    ],
    [
      'metres',
      geojson([{ name: 'Kayes' }], {
        type: 'Polygon',
        coordinates: [[[612000, 1400000]]],
      }),
      'EPSG:4326',
    ],
    ['a level 7', geojson([{ name: 'Kayes', level: 7 }]), 'not 0 to 4'],
  ])('explains what is wrong: %s', (_case, text, message) => {
    expect(() => parseBoundaries(text)).toThrow(message);
  });

  it('refuses a code used twice, and a file without the first level', () => {
    const twice = [
      { name: 'Kayes', code: 'ML01' },
      { name: 'Ségou', code: 'ML01' },
    ];
    expect(() => mergeBoundaries([parseBoundaries(geojson(twice))])).toThrow(
      'the code ML01 (Ségou) is twice',
    );
    expect(() =>
      mergeBoundaries([parseBoundaries(geojson([{ name: 'Kati' }]), 2)]),
    ).toThrow('no area of level 1');
  });
});
