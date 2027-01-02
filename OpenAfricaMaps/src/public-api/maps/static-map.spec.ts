import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { decodeMvt } from './mvt-decoder';
import { rasterizeStaticSvg } from './static-map.raster';
import {
  renderStaticMapSvg,
  visibleTilesForViewport,
} from './static-map.renderer';

function encodeVarint(value: number): Buffer {
  const out: number[] = [];
  let v = value >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return Buffer.from(out);
}

function encodeZigzag32(n: number): number {
  return ((n << 1) ^ (n >> 31)) >>> 0;
}

function cmd(id: number, count: number): number {
  return (id & 0x7) | (count << 3);
}

function fieldBytes(fieldNum: number, payload: Buffer): Buffer {
  return Buffer.concat([
    encodeVarint((fieldNum << 3) | 2),
    encodeVarint(payload.length),
    payload,
  ]);
}

function fieldVarint(fieldNum: number, value: number): Buffer {
  return Buffer.concat([
    encodeVarint((fieldNum << 3) | 0),
    encodeVarint(value),
  ]);
}

function packVarints(values: number[]): Buffer {
  return Buffer.concat(values.map(encodeVarint));
}

/** Square of water covering the whole tile and its buffer, with a hole. */
function buildWaterTile(): Buffer {
  const square = (from: number, side: number, clockwise: boolean) => {
    const [a, b] = clockwise ? [side, 0] : [0, side];
    return [a, b, b, a, -a, -b]
      .map(encodeZigzag32)
      .reduce(
        (cmds, v) => [...cmds, v],
        [cmd(1, 1), encodeZigzag32(from), encodeZigzag32(from), cmd(2, 3)],
      );
  };
  // After the first ring the cursor is at (-64, 4160); the hole starts from there.
  const exterior = [...square(-64, 4224, true), cmd(7, 1)];
  const hole = square(0, 400, false);
  hole[1] = encodeZigzag32(64 + 1800);
  hole[2] = encodeZigzag32(-4160 + 1800);
  const feature = Buffer.concat([
    fieldVarint(3, 3),
    fieldBytes(4, packVarints([...exterior, ...hole, cmd(7, 1)])),
  ]);
  return fieldBytes(
    3,
    Buffer.concat([
      fieldVarint(15, 2),
      fieldBytes(1, Buffer.from('water', 'utf8')),
      fieldBytes(2, feature),
      fieldVarint(5, 4096),
    ]),
  );
}

function buildPlacesTile(places: Array<[string, number, number]>): Buffer {
  return fieldBytes(
    3,
    Buffer.concat([
      fieldVarint(15, 2),
      fieldBytes(1, Buffer.from('places', 'utf8')),
      ...places.map(([, x, y], i) =>
        fieldBytes(
          2,
          Buffer.concat([
            fieldBytes(2, packVarints([0, i])),
            fieldVarint(3, 1),
            fieldBytes(
              4,
              packVarints([cmd(1, 1), encodeZigzag32(x), encodeZigzag32(y)]),
            ),
          ]),
        ),
      ),
      fieldBytes(3, Buffer.from('name', 'utf8')),
      ...places.map(([name]) =>
        fieldBytes(4, fieldBytes(1, Buffer.from(name, 'utf8'))),
      ),
      fieldVarint(5, 4096),
    ]),
  );
}

const VIEW = {
  centerLat: 0,
  centerLng: 0,
  zoom: 1,
  width: 400,
  height: 400,
  theme: 'light' as const,
  markers: [],
  path: [],
};

function buildSyntheticMvtTile(): Buffer {
  // Value 0: "Bamako" (string_value = field 1)
  const valBamako = fieldBytes(1, Buffer.from('Bamako', 'utf8'));
  // Value 1: "primary"
  const valPrimary = fieldBytes(1, Buffer.from('primary', 'utf8'));

  // Feature 1: Polygon in water (MoveTo(100,100), LineTo(500,100), LineTo(500,500), ClosePath)
  const polyGeom = packVarints([
    cmd(1, 1),
    encodeZigzag32(100),
    encodeZigzag32(100),
    cmd(2, 2),
    encodeZigzag32(400),
    encodeZigzag32(0),
    encodeZigzag32(0),
    encodeZigzag32(400),
    cmd(7, 1),
  ]);
  const waterFeat = Buffer.concat([
    fieldVarint(3, 3), // POLYGON
    fieldBytes(4, polyGeom),
  ]);
  const waterLayer = Buffer.concat([
    fieldVarint(15, 2),
    fieldBytes(1, Buffer.from('water', 'utf8')),
    fieldBytes(2, waterFeat),
    fieldVarint(5, 4096),
  ]);

  // Feature 2: Road LineString with kind="primary"
  const roadGeom = packVarints([
    cmd(1, 1),
    encodeZigzag32(200),
    encodeZigzag32(2048),
    cmd(2, 1),
    encodeZigzag32(3600),
    encodeZigzag32(0),
  ]);
  const roadFeat = Buffer.concat([
    fieldBytes(2, packVarints([0, 0])), // tag key[0]="kind" val[0]="primary"
    fieldVarint(3, 2), // LINESTRING
    fieldBytes(4, roadGeom),
  ]);
  const roadsLayer = Buffer.concat([
    fieldVarint(15, 2),
    fieldBytes(1, Buffer.from('roads', 'utf8')),
    fieldBytes(2, roadFeat),
    fieldBytes(3, Buffer.from('kind', 'utf8')),
    fieldBytes(4, valPrimary),
    fieldVarint(5, 4096),
  ]);

  // Feature 3: Place Point with name="Bamako"
  const pointGeom = packVarints([
    cmd(1, 1),
    encodeZigzag32(2048),
    encodeZigzag32(2048),
  ]);
  const placeFeat = Buffer.concat([
    fieldBytes(2, packVarints([0, 0])),
    fieldVarint(3, 1), // POINT
    fieldBytes(4, pointGeom),
  ]);
  const placesLayer = Buffer.concat([
    fieldVarint(15, 2),
    fieldBytes(1, Buffer.from('places', 'utf8')),
    fieldBytes(2, placeFeat),
    fieldBytes(3, Buffer.from('name', 'utf8')),
    fieldBytes(4, valBamako),
    fieldVarint(5, 4096),
  ]);

  return Buffer.concat([
    fieldBytes(3, waterLayer),
    fieldBytes(3, roadsLayer),
    fieldBytes(3, placesLayer),
  ]);
}

describe('MVT decoder & Static Map SVG renderer', () => {
  it('decodes raw and gzipped MVT layers with polygons, lines, points and tags', async () => {
    const raw = buildSyntheticMvtTile();
    for (const payload of [raw, gzipSync(raw)]) {
      const decoded = await decodeMvt(payload);
      expect(decoded.layers.map((l) => l.name)).toEqual([
        'water',
        'roads',
        'places',
      ]);

      const water = decoded.layers[0].features[0];
      expect(water.type).toBe('POLYGON');
      expect(water.geometry[0][0]).toEqual([100, 100]);
      expect(water.geometry[0][water.geometry[0].length - 1]).toEqual([
        100, 100,
      ]);

      const road = decoded.layers[1].features[0];
      expect(road.type).toBe('LINESTRING');
      expect(road.tags).toEqual({ kind: 'primary' });

      const place = decoded.layers[2].features[0];
      expect(place.type).toBe('POINT');
      expect(place.tags).toEqual({ name: 'Bamako' });
      expect(place.geometry).toEqual([[[2048, 2048]]]);
    }
  });

  it('decodes a shape of more points than a call takes arguments', async () => {
    const points = 150_000;
    const line = new Array<number>(2 * points + 4).fill(encodeZigzag32(1));
    line[0] = cmd(1, 1);
    line[3] = cmd(2, points);
    const feature = Buffer.concat([
      fieldVarint(3, 2),
      fieldBytes(4, packVarints(line)),
    ]);
    const layer = Buffer.concat([
      fieldBytes(1, Buffer.from('roads', 'utf8')),
      fieldBytes(2, feature),
    ]);
    const { layers } = await decodeMvt(fieldBytes(3, layer));
    expect(layers[0].features[0].geometry[0]).toHaveLength(points + 1);
  });

  it('renders an SVG static map with basemap layers, markers, path and XML escaping', async () => {
    const tileBuf = buildSyntheticMvtTile();
    const { tiles } = visibleTilesForViewport(12.6392, -8.0028, 13, 600, 400);
    expect(tiles.length).toBeGreaterThan(0);

    const svg = await renderStaticMapSvg(
      {
        centerLat: 12.6392,
        centerLng: -8.0028,
        zoom: 13,
        width: 600,
        height: 400,
        theme: 'dark',
        markers: [
          {
            lat: 12.6392,
            lng: -8.0028,
            color: '#E63946',
            label: 'A<B',
          },
        ],
        path: [
          [12.6392, -8.0028],
          [12.65, -7.99],
        ],
      },
      () => Promise.resolve(tileBuf),
    );

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(
      true,
    );
    expect(svg).toContain('width="600" height="400"');
    expect(svg).toContain('Bamako');
    expect(svg).toContain('<polyline');
    expect(svg).toContain('#E63946');
    expect(svg).toContain('A&lt;B');
    expect(svg).toContain('OpenStreetMap');
  });

  it('fills the water where neighbouring tiles overlap, and keeps islands', async () => {
    const water = buildWaterTile();
    // Zoom 1, centred on (0, 0): four tiles meet in the middle of the image.
    const svg = await renderStaticMapSvg(VIEW, () => Promise.resolve(water));
    const { data, info } = await sharp(Buffer.from(svg))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => [
      ...data.subarray(
        (y * info.width + x) * info.channels,
        (y * info.width + x) * info.channels + 3,
      ),
    ];

    const waterColor = [0x7a, 0xd7, 0xe6];
    expect(pixel(200, 100)).toEqual(waterColor);
    expect(pixel(200, 200)).toEqual(waterColor);
    // Middle of the hole: (2000, 2000) of 4096, in a 256 px tile starting at 200.
    expect(pixel(325, 325)).toEqual([0xec, 0xeb, 0xe8]);
  });

  it('writes each place once, most important first, without overlaps', async () => {
    const tiles: Record<string, Buffer> = {
      // The right-hand tile owns Bamako; the left-hand one repeats it.
      '0,0': buildPlacesTile([
        ['Bamako', 4096 + 1000, 2048],
        ['Kati', 2600, 2600],
      ]),
      '1,0': buildPlacesTile([
        ['Bamako', 1000, 2048],
        ['Trop pres', 1010, 2060],
      ]),
    };
    const svg = await renderStaticMapSvg(VIEW, (_z, x, y) =>
      Promise.resolve(tiles[`${x},${y}`] ?? null),
    );

    const labels = [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
    expect(labels.slice(0, -1)).toEqual(['Bamako', 'Kati']);
  });

  it('rasterizes SVG static maps into PNG and WebP buffers with optional retina scaling', async () => {
    const tileBuf = buildSyntheticMvtTile();
    const svg = await renderStaticMapSvg(
      {
        centerLat: 12.6392,
        centerLng: -8.0028,
        zoom: 13,
        width: 300,
        height: 200,
        theme: 'light',
        markers: [{ lat: 12.6392, lng: -8.0028, color: '#C4502A', label: 'A' }],
        path: [],
      },
      () => Promise.resolve(tileBuf),
    );

    const pngBuf = await rasterizeStaticSvg(svg, {
      format: 'png',
      width: 300,
      height: 200,
      scale: 2,
    });
    expect(pngBuf.subarray(0, 4)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    );
    const pngMeta = await sharp(pngBuf).metadata();
    expect(pngMeta.width).toBe(600);
    expect(pngMeta.height).toBe(400);

    const webpBuf = await rasterizeStaticSvg(svg, {
      format: 'webp',
      width: 300,
      height: 200,
      scale: 1,
      quality: 80,
    });
    expect(webpBuf.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(webpBuf.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const webpMeta = await sharp(webpBuf).metadata();
    expect(webpMeta.width).toBe(300);
    expect(webpMeta.height).toBe(200);
  });
});
