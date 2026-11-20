import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { open, readFile, stat, type FileHandle } from 'node:fs/promises';
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';
import sharp from 'sharp';
import { RedisService } from '../../redis/redis.service';
import { dataPath } from '../../tools/data-dir';
import { currentVersion } from '../../tools/versioned-dir';
import type { LatLng } from '../coordinates.types';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import {
  bilinearSample,
  latLngToTilePixel,
  samplePathPoints,
  summarizeElevationProfile,
  type ElevationSummary,
} from './terrarium';

export type ElevationProvider = 'local' | 'remote' | 'open-meteo' | 'auto';

export interface ElevationPointResult {
  readonly latitude: number;
  readonly longitude: number;
  readonly elevationMeters: number | null;
  readonly source: 'local-dem' | 'remote-dem' | 'open-meteo';
}

export interface ElevationProfilePoint extends ElevationPointResult {
  readonly distanceMeters: number;
}

export interface ElevationProfileResult {
  readonly points: ElevationProfilePoint[];
  readonly summary: ElevationSummary;
  readonly source: 'local-dem' | 'remote-dem' | 'open-meteo';
}

interface DecodedTile {
  readonly pixels: Uint8Array;
  readonly channels: number;
  readonly size: number;
}

class LocalPmtilesSource implements Source {
  constructor(
    private readonly handle: FileHandle,
    private readonly key: string,
  ) {}

  getKey(): string {
    return this.key;
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await this.handle.read(buffer, 0, length, offset);
    const slice = buffer.subarray(0, bytesRead);
    return {
      data: slice.buffer.slice(slice.byteOffset, slice.byteOffset + bytesRead),
    };
  }
}

const TILE_LRU_LIMIT = 64;
const POINT_CACHE_TTL_SECONDS = 7 * 24 * 3600;
const FETCH_TIMEOUT_MS = 8_000;
const OPEN_METEO_BATCH_SIZE = 100;

@Injectable()
export class ElevationService implements OnModuleDestroy {
  private readonly tileLru = new Map<string, DecodedTile | null>();
  private pmtilesPath: string | null = null;
  private pmtilesHandle: FileHandle | null = null;
  private pmtilesArchive: PMTiles | null = null;

  constructor(@Optional() private readonly redis?: RedisService) {}

  async onModuleDestroy(): Promise<void> {
    await this.closePmtiles();
  }

  async elevations(
    locations: readonly LatLng[],
  ): Promise<{ points: ElevationPointResult[]; source: string }> {
    const provider = this.configuredProvider();
    const zoom = this.configuredZoom();

    if (provider === 'local') {
      const points = await this.sampleFromTerrarium(locations, zoom, 'local');
      return { points, source: 'local-dem' };
    }
    if (provider === 'remote') {
      const points = await this.sampleFromTerrarium(locations, zoom, 'remote');
      return { points, source: 'remote-dem' };
    }
    if (provider === 'open-meteo') {
      const points = await this.fetchOpenMeteo(locations);
      return { points, source: 'open-meteo' };
    }

    // auto mode: local DEM -> remote Terrarium URL -> Open-Meteo fallback
    const localFound = await this.tryLocalTerrarium(locations, zoom);
    if (localFound) {
      return { points: localFound, source: 'local-dem' };
    }

    if (this.remoteTilesTemplate()) {
      const points = await this.sampleFromTerrarium(locations, zoom, 'remote');
      return { points, source: 'remote-dem' };
    }

    if (this.openMeteoUrl()) {
      const points = await this.fetchOpenMeteo(locations);
      return { points, source: 'open-meteo' };
    }

    throw PublicApiError.unavailable(
      PublicErrorCode.TILES_NOT_READY,
      'No elevation data source is configured or available on this node.',
    );
  }

  async profile(
    path: readonly LatLng[],
    sampleDistanceMeters = 100,
  ): Promise<ElevationProfileResult> {
    const sampled = samplePathPoints(path, sampleDistanceMeters, 250);
    const { points, source } = await this.elevations(sampled);
    const merged: ElevationProfilePoint[] = sampled.map((pt, idx) => ({
      latitude: pt.latitude,
      longitude: pt.longitude,
      elevationMeters: points[idx]?.elevationMeters ?? null,
      distanceMeters: pt.distanceMeters,
      source: points[idx]?.source ?? (source as ElevationPointResult['source']),
    }));
    const summary = summarizeElevationProfile(merged);
    return {
      points: merged,
      summary,
      source: source as ElevationPointResult['source'],
    };
  }

  private configuredProvider(): ElevationProvider {
    const raw = process.env.OAM_ELEVATION_PROVIDER?.trim().toLowerCase();
    if (raw === 'local' || raw === 'remote' || raw === 'open-meteo') return raw;
    return 'auto';
  }

  private configuredZoom(): number {
    const n = Number(process.env.OAM_ELEVATION_ZOOM ?? 12);
    if (!Number.isInteger(n) || n < 0 || n > 15) return 12;
    return n;
  }

  private remoteTilesTemplate(): string | null {
    const raw = process.env.OAM_ELEVATION_TILES_URL?.trim();
    return raw ? raw : null;
  }

  private openMeteoUrl(): string | null {
    const raw = process.env.OAM_OPEN_METEO_ELEVATION_URL;
    if (raw === undefined) return 'https://api.open-meteo.com/v1/elevation';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.toLowerCase() === 'off' || trimmed.toLowerCase() === 'none') {
      return null;
    }
    return trimmed;
  }

  private async tryLocalTerrarium(
    locations: readonly LatLng[],
    zoom: number,
  ): Promise<ElevationPointResult[] | null> {
    const rootCandidates = await this.localTileRoots();
    const hasPmtiles = await this.openLocalPmtiles();
    if (rootCandidates.length === 0 && !hasPmtiles) return null;

    const results: ElevationPointResult[] = [];
    for (const loc of locations) {
      const coord = latLngToTilePixel(loc.latitude, loc.longitude, zoom);
      const tile = await this.loadLocalDecodedTile(coord.z, coord.x, coord.y, rootCandidates, hasPmtiles);
      if (!tile) {
        results.push({
          latitude: loc.latitude,
          longitude: loc.longitude,
          elevationMeters: null,
          source: 'local-dem',
        });
        continue;
      }
      const elev = bilinearSample(
        tile.pixels,
        tile.channels,
        tile.size,
        coord.px,
        coord.py,
      );
      results.push({
        latitude: loc.latitude,
        longitude: loc.longitude,
        elevationMeters: Number(elev.toFixed(1)),
        source: 'local-dem',
      });
    }
    return results;
  }

  private async sampleFromTerrarium(
    locations: readonly LatLng[],
    zoom: number,
    mode: 'local' | 'remote',
  ): Promise<ElevationPointResult[]> {
    if (mode === 'local') {
      const localPoints = await this.tryLocalTerrarium(locations, zoom);
      if (!localPoints) {
        throw PublicApiError.unavailable(
          PublicErrorCode.TILES_NOT_READY,
          'Local DEM tiles are not available under data/elevation/current.',
        );
      }
      return localPoints;
    }

    const template = this.remoteTilesTemplate();
    if (!template) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'OAM_ELEVATION_TILES_URL is not configured.',
      );
    }

    const out: ElevationPointResult[] = [];
    for (const loc of locations) {
      const cached = await this.readPointCache('remote-dem', zoom, loc);
      if (cached !== undefined) {
        out.push({
          latitude: loc.latitude,
          longitude: loc.longitude,
          elevationMeters: cached,
          source: 'remote-dem',
        });
        continue;
      }

      const coord = latLngToTilePixel(loc.latitude, loc.longitude, zoom);
      const tile = await this.loadRemoteDecodedTile(
        template,
        coord.z,
        coord.x,
        coord.y,
      );
      const elev = tile
        ? Number(
            bilinearSample(
              tile.pixels,
              tile.channels,
              tile.size,
              coord.px,
              coord.py,
            ).toFixed(1),
          )
        : null;
      await this.writePointCache('remote-dem', zoom, loc, elev);
      out.push({
        latitude: loc.latitude,
        longitude: loc.longitude,
        elevationMeters: elev,
        source: 'remote-dem',
      });
    }
    return out;
  }

  private async fetchOpenMeteo(
    locations: readonly LatLng[],
  ): Promise<ElevationPointResult[]> {
    const baseUrl = this.openMeteoUrl();
    if (!baseUrl) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'Elevation provider is disabled.',
      );
    }

    const results: Array<ElevationPointResult | undefined> = new Array(
      locations.length,
    );
    const missingIndexes: number[] = [];

    for (let i = 0; i < locations.length; i++) {
      const cached = await this.readPointCache('open-meteo', 0, locations[i]);
      if (cached !== undefined) {
        results[i] = {
          latitude: locations[i].latitude,
          longitude: locations[i].longitude,
          elevationMeters: cached,
          source: 'open-meteo',
        };
      } else {
        missingIndexes.push(i);
      }
    }

    for (let offset = 0; offset < missingIndexes.length; offset += OPEN_METEO_BATCH_SIZE) {
      const chunk = missingIndexes.slice(offset, offset + OPEN_METEO_BATCH_SIZE);
      const lats = chunk.map((idx) => locations[idx].latitude.toFixed(6)).join(',');
      const lngs = chunk.map((idx) => locations[idx].longitude.toFixed(6)).join(',');
      const url = `${baseUrl}?latitude=${lats}&longitude=${lngs}`;

      let payload: { elevation?: unknown } | null = null;
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        payload = (await res.json()) as { elevation?: unknown };
      } catch (err) {
        throw PublicApiError.unavailable(
          PublicErrorCode.TILES_NOT_READY,
          `Elevation upstream failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      const arr = Array.isArray(payload?.elevation) ? payload.elevation : [];
      for (let j = 0; j < chunk.length; j++) {
        const origIdx = chunk[j];
        const rawVal = arr[j];
        const elev =
          typeof rawVal === 'number' && Number.isFinite(rawVal)
            ? Number(rawVal.toFixed(1))
            : null;
        await this.writePointCache('open-meteo', 0, locations[origIdx], elev);
        results[origIdx] = {
          latitude: locations[origIdx].latitude,
          longitude: locations[origIdx].longitude,
          elevationMeters: elev,
          source: 'open-meteo',
        };
      }
    }

    return results.map(
      (r, idx) =>
        r ?? {
          latitude: locations[idx].latitude,
          longitude: locations[idx].longitude,
          elevationMeters: null,
          source: 'open-meteo',
        },
    );
  }

  private async localTileRoots(): Promise<string[]> {
    const roots: string[] = [];
    const currentDir = dataPath('elevation', 'current');
    if (await existsDir(currentDir)) roots.push(currentDir);
    const version = await currentVersion(dataPath('elevation'));
    if (version) {
      const verDir = dataPath('elevation', version);
      if (await existsDir(verDir)) roots.push(verDir);
    }
    return roots;
  }

  private async openLocalPmtiles(): Promise<PMTiles | null> {
    const version = await currentVersion(dataPath('elevation'));
    const candidates = [
      dataPath('elevation', 'current', 'dem.pmtiles'),
      ...(version ? [dataPath('elevation', version, 'dem.pmtiles')] : []),
    ];
    let target: string | null = null;
    for (const candidate of candidates) {
      try {
        const st = await stat(candidate);
        if (st.isFile()) {
          target = candidate;
          break;
        }
      } catch {
        // missing candidate
      }
    }
    if (!target) {
      await this.closePmtiles();
      return null;
    }
    if (this.pmtilesPath === target && this.pmtilesArchive) {
      return this.pmtilesArchive;
    }
    await this.closePmtiles();
    const handle = await open(target, 'r');
    const archive = new PMTiles(new LocalPmtilesSource(handle, target));
    this.pmtilesPath = target;
    this.pmtilesHandle = handle;
    this.pmtilesArchive = archive;
    return archive;
  }

  private async closePmtiles(): Promise<void> {
    const prev = this.pmtilesHandle;
    this.pmtilesPath = null;
    this.pmtilesHandle = null;
    this.pmtilesArchive = null;
    await prev?.close().catch(() => {});
  }

  private async loadLocalDecodedTile(
    z: number,
    x: number,
    y: number,
    roots: readonly string[],
    pmtiles: PMTiles | null,
  ): Promise<DecodedTile | null> {
    const lruKey = `local:${z}:${x}:${y}`;
    if (this.tileLru.has(lruKey)) {
      const hit = this.tileLru.get(lruKey) ?? null;
      this.tileLru.delete(lruKey);
      this.tileLru.set(lruKey, hit);
      return hit;
    }

    let rawBuffer: Buffer | null = null;
    for (const root of roots) {
      for (const ext of ['png', 'webp']) {
        try {
          rawBuffer = await readFile(`${root}/${z}/${x}/${y}.${ext}`);
          break;
        } catch {
          // try next extension/root
        }
      }
      if (rawBuffer) break;
    }

    if (!rawBuffer && pmtiles) {
      try {
        const resp = await pmtiles.getZxy(z, x, y);
        if (resp?.data) rawBuffer = Buffer.from(resp.data);
      } catch {
        rawBuffer = null;
      }
    }

    const decoded = rawBuffer ? await this.decodeRasterTile(rawBuffer) : null;
    this.rememberTile(lruKey, decoded);
    return decoded;
  }

  private async loadRemoteDecodedTile(
    template: string,
    z: number,
    x: number,
    y: number,
  ): Promise<DecodedTile | null> {
    const url = template
      .replace('{z}', String(z))
      .replace('{x}', String(x))
      .replace('{y}', String(y));
    const lruKey = `remote:${url}`;
    if (this.tileLru.has(lruKey)) {
      const hit = this.tileLru.get(lruKey) ?? null;
      this.tileLru.delete(lruKey);
      this.tileLru.set(lruKey, hit);
      return hit;
    }

    let decoded: DecodedTile | null = null;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        decoded = await this.decodeRasterTile(buf);
      } else if (res.status !== 404 && res.status !== 204) {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        `Remote DEM tile fetch failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    this.rememberTile(lruKey, decoded);
    return decoded;
  }

  private async decodeRasterTile(buf: Buffer): Promise<DecodedTile> {
    const { data, info } = await sharp(buf)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return {
      pixels: new Uint8Array(data),
      channels: info.channels,
      size: info.width,
    };
  }

  private rememberTile(key: string, tile: DecodedTile | null): void {
    if (this.tileLru.size >= TILE_LRU_LIMIT) {
      const oldest = this.tileLru.keys().next();
      if (!oldest.done) this.tileLru.delete(oldest.value);
    }
    this.tileLru.set(key, tile);
  }

  private async readPointCache(
    source: string,
    zoom: number,
    loc: LatLng,
  ): Promise<number | null | undefined> {
    if (!this.redis) return undefined;
    const key = `oam:dem:pt:${source}:${zoom}:${loc.latitude.toFixed(4)}:${loc.longitude.toFixed(4)}`;
    const val = await this.redis.get<{ elevationMeters: number | null }>(key);
    return val ? val.elevationMeters : undefined;
  }

  private async writePointCache(
    source: string,
    zoom: number,
    loc: LatLng,
    elevationMeters: number | null,
  ): Promise<void> {
    if (!this.redis) return;
    const key = `oam:dem:pt:${source}:${zoom}:${loc.latitude.toFixed(4)}:${loc.longitude.toFixed(4)}`;
    await this.redis
      .set(key, { elevationMeters }, POINT_CACHE_TTL_SECONDS)
      .catch(() => {});
  }
}

async function existsDir(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}
