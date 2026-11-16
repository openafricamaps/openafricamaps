import { lineStringWkt, multiPolygonWkt } from './geometry-wkt';

/**
 * La traduction GeoJSON → WKT, pure et sans base. Ces tests vérifient les DEUX
 * choses qui, si elles cassaient, produiraient soit un WKT qu'`ST_GeomFromText`
 * rejette, soit une surface fausse : la mise en MultiPolygon systématique, et
 * l'écart de l'inexploitable.
 */
describe('geometry-wkt — lineStringWkt', () => {
  it('rend un LINESTRING dans l’ordre GeoJSON longitude latitude', () => {
    expect(
      lineStringWkt([
        [-8.0, 12.6],
        [-8.0, 12.7],
      ]),
    ).toBe('LINESTRING(-8 12.6, -8 12.7)');
  });

  it('écarte une ligne de moins de deux points — un point n’est pas une ligne', () => {
    expect(lineStringWkt([[-8.0, 12.6]])).toBeNull();
    expect(lineStringWkt([])).toBeNull();
  });
});

describe('geometry-wkt — multiPolygonWkt', () => {
  const square: [number, number][] = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ];

  it('emballe TOUJOURS un Polygon simple en MultiPolygon — la colonne est uniforme', () => {
    const wkt = multiPolygonWkt({ type: 'Polygon', coordinates: [square] });
    // WKT MultiPolygon = trois niveaux de parenthèses : multipolygone, polygone,
    // anneau. Un Polygon simple devient MULTIPOLYGON(((anneau))).
    expect(wkt).toBe('MULTIPOLYGON(((0 0, 0 1, 1 1, 1 0, 0 0)))');
  });

  it('préserve un trou (anneau intérieur)', () => {
    const hole: [number, number][] = [
      [0.25, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
      [0.75, 0.25],
      [0.25, 0.25],
    ];
    const wkt = multiPolygonWkt({
      type: 'Polygon',
      coordinates: [square, hole],
    });
    expect(wkt).toContain('(0 0, 0 1, 1 1, 1 0, 0 0)');
    expect(wkt).toContain(
      '(0.25 0.25, 0.25 0.75, 0.75 0.75, 0.75 0.25, 0.25 0.25)',
    );
    expect(wkt?.startsWith('MULTIPOLYGON((')).toBe(true);
  });

  it('concatène plusieurs polygones d’un MultiPolygon', () => {
    const other: [number, number][] = [
      [2, 2],
      [2, 3],
      [3, 3],
      [3, 2],
      [2, 2],
    ];
    const wkt = multiPolygonWkt({
      type: 'MultiPolygon',
      coordinates: [[square], [other]],
    });
    expect(wkt).toBe(
      'MULTIPOLYGON(((0 0, 0 1, 1 1, 1 0, 0 0)), ((2 2, 2 3, 3 3, 3 2, 2 2)))',
    );
  });

  it('écarte un anneau extérieur trop pauvre (< 4 positions)', () => {
    expect(
      multiPolygonWkt({
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [0, 1],
            [0, 0],
          ],
        ],
      }),
    ).toBeNull();
  });

  it('écarte une géométrie non surfacique', () => {
    expect(
      multiPolygonWkt({
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      }),
    ).toBeNull();
    expect(multiPolygonWkt({ type: 'Point', coordinates: [0, 0] })).toBeNull();
  });
});
