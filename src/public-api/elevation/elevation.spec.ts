import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { ElevationService } from './elevation.service';
import {
  bilinearSample,
  decodeTerrariumRgb,
  encodeTerrariumRgb,
  latLngToTilePixel,
  samplePathPoints,
  summarizeElevationProfile,
} from './terrarium';

describe('Elevation Terrarium & Service', () => {
  const savedEnv = { ...process.env };
  let tmpDataDir: string;

  beforeEach(async () => {
    tmpDataDir = await mkdtemp(join(tmpdir(), 'oam-dem-'));
    process.env.OAM_DATA_DIR = tmpDataDir;
  });

  afterEach(async () => {
    process.env = { ...savedEnv };
    jest.restoreAllMocks();
    await rm(tmpDataDir, { recursive: true, force: true });
  });

  it('decodes and encodes Terrarium RGB elevations accurately', () => {
    expect(decodeTerrariumRgb(128, 0, 0)).toBeCloseTo(0, 3);
    const [r, g, b] = encodeTerrariumRgb(342.5);
    expect(decodeTerrariumRgb(r, g, b)).toBeCloseTo(342.5, 1);

    const tile = latLngToTilePixel(12.6392, -8.0028, 12, 256);
    expect(tile.z).toBe(12);
    expect(tile.x).toBeGreaterThan(1900);
    expect(tile.y).toBeGreaterThan(1800);
  });

  it('samples path points bounded by maxSamples and summarizes slope/ascent/descent', () => {
    const samples = samplePathPoints(
      [
        { latitude: 12.63, longitude: -8.01 },
        { latitude: 12.66, longitude: -7.99 },
      ],
      50,
      20,
    );
    expect(samples.length).toBeGreaterThan(2);
    expect(samples.length).toBeLessThanOrEqual(20);
    expect(samples[0].distanceMeters).toBe(0);
    expect(samples[samples.length - 1].distanceMeters).toBeGreaterThan(3000);

    const summary = summarizeElevationProfile([
      { distanceMeters: 0, elevationMeters: 320 },
      { distanceMeters: 100, elevationMeters: 335 },
      { distanceMeters: 200, elevationMeters: 325 },
    ]);
    expect(summary).toEqual({
      minMeters: 320,
      maxMeters: 335,
      ascentMeters: 15,
      descentMeters: 10,
      totalDistanceMeters: 200,
      maxSlopePercent: 15,
    });
  });

  it('reads elevation from local Terrarium PNG tiles with bilinear interpolation', async () => {
    const lat = 12.6392;
    const lng = -8.0028;
    const coord = latLngToTilePixel(lat, lng, 12, 256);
    const tileDir = join(
      tmpDataDir,
      'elevation',
      'current',
      String(coord.z),
      String(coord.x),
    );
    await mkdir(tileDir, { recursive: true });

    const [r, g, b] = encodeTerrariumRgb(418.25);
    const raw = Buffer.alloc(256 * 256 * 3);
    for (let i = 0; i < 256 * 256; i++) {
      raw[i * 3] = r;
      raw[i * 3 + 1] = g;
      raw[i * 3 + 2] = b;
    }
    const pngBuf = await sharp(raw, {
      raw: { width: 256, height: 256, channels: 3 },
    })
      .png()
      .toBuffer();
    await writeFile(join(tileDir, `${coord.y}.png`), pngBuf);

    expect(bilinearSample(raw, 3, 256, coord.px, coord.py)).toBeCloseTo(
      418.25,
      1,
    );

    process.env.OAM_ELEVATION_PROVIDER = 'local';
    const service = new ElevationService();
    const res = await service.elevations([{ latitude: lat, longitude: lng }]);
    expect(res.source).toBe('local-dem');
    expect(res.points[0].elevationMeters).toBeCloseTo(418.3, 1);
    await service.onModuleDestroy();
  });

  it('falls back to Open-Meteo when local and remote tile URLs are absent', async () => {
    process.env.OAM_ELEVATION_PROVIDER = 'auto';
    process.env.OAM_ELEVATION_TILES_URL = '';
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ elevation: [352.4, 378.9] }),
    } as Response);

    const service = new ElevationService();
    const profile = await service.profile(
      [
        { latitude: 12.6392, longitude: -8.0028 },
        { latitude: 12.6405, longitude: -8.0015 },
      ],
      500,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(profile.source).toBe('open-meteo');
    expect(profile.summary.minMeters).toBe(352.4);
    expect(profile.summary.maxMeters).toBe(378.9);
    expect(profile.summary.ascentMeters).toBe(27);
    await service.onModuleDestroy();
  });

  it('throws 503 when local DEM is required but absent', async () => {
    process.env.OAM_ELEVATION_PROVIDER = 'local';
    const service = new ElevationService();
    await expect(
      service.elevations([{ latitude: 12.6392, longitude: -8.0028 }]),
    ).rejects.toThrow(/Local DEM tiles are not available/i);
    await service.onModuleDestroy();
  });
});
