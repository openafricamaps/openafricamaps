import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { open, stat, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';
import { dataPath } from '../../tools/data-dir';
import { currentVersion } from '../../tools/versioned-dir';

const REFRESH_MS = 15_000;
const SATELLITE_FILE = 'satellite.pmtiles';

class LocalFileSource implements Source {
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

export interface SatelliteTile {
  readonly data: Buffer;
  readonly version: string;
  readonly contentType: string;
}

export interface SatelliteDescriptor {
  readonly available: boolean;
  readonly tiles: string | null;
  readonly maxzoom: number;
  readonly attribution: string | null;
}

@Injectable()
export class SatelliteReader implements OnModuleDestroy {
  private handle: FileHandle | null = null;
  private archive: PMTiles | null = null;
  private activeVersion: string | null = null;
  private checkedAt = 0;

  async onModuleDestroy(): Promise<void> {
    await this.closeHandle();
  }

  remoteTilesUrl(): string | null {
    const url = process.env.OAM_SATELLITE_TILES_URL?.trim();
    return url ? url : null;
  }

  maxZoom(): number {
    const z = Number(process.env.OAM_SATELLITE_MAXZOOM ?? 14);
    return Number.isInteger(z) && z >= 0 && z <= 22 ? z : 14;
  }

  attribution(): string {
    return (
      process.env.OAM_SATELLITE_ATTRIBUTION?.trim() ||
      '© Sentinel-2 Cloudless · OpenAfricaMaps'
    );
  }

  async hasLocalArchive(): Promise<boolean> {
    await this.refreshIfNeeded();
    return this.archive !== null;
  }

  async isAvailable(): Promise<boolean> {
    if (this.remoteTilesUrl()) return true;
    return this.hasLocalArchive();
  }

  async descriptor(
    baseUrl: string,
    key?: string | null,
  ): Promise<SatelliteDescriptor> {
    const maxzoom = this.maxZoom();
    const remote = this.remoteTilesUrl();
    if (remote) {
      return {
        available: true,
        tiles: remote,
        maxzoom,
        attribution: this.attribution(),
      };
    }
    const localOk = await this.hasLocalArchive();
    if (!localOk) {
      return {
        available: false,
        tiles: null,
        maxzoom,
        attribution: null,
      };
    }
    const baseTileUrl = `${baseUrl}/tiles/satellite/{z}/{x}/{y}`;
    const tiles = key ? `${baseTileUrl}?key=${encodeURIComponent(key)}` : baseTileUrl;
    return {
      available: true,
      tiles,
      maxzoom,
      attribution: this.attribution(),
    };
  }

  async tile(z: number, x: number, y: number): Promise<SatelliteTile | null> {
    await this.refreshIfNeeded();
    if (!this.archive || !this.activeVersion) return null;
    const resp = await this.archive.getZxy(z, x, y);
    if (!resp) return null;
    const data = Buffer.from(resp.data);
    return {
      data,
      version: this.activeVersion,
      contentType: detectRasterContentType(data),
    };
  }

  private async refreshIfNeeded(): Promise<void> {
    if (Date.now() - this.checkedAt < REFRESH_MS) return;
    this.checkedAt = Date.now();

    const satRoot = dataPath('tiles', 'satellite');
    const version = await currentVersion(satRoot);
    const candidates = [
      ...(version ? [{ ver: version, file: join(satRoot, version, SATELLITE_FILE) }] : []),
      { ver: 'current', file: join(satRoot, 'current', SATELLITE_FILE) },
    ];

    for (const candidate of candidates) {
      try {
        const st = await stat(candidate.file);
        if (!st.isFile()) continue;
        if (this.activeVersion === candidate.ver && this.archive) return;
        await this.closeHandle();
        const handle = await open(candidate.file, 'r');
        this.handle = handle;
        this.archive = new PMTiles(new LocalFileSource(handle, candidate.file));
        this.activeVersion = candidate.ver;
        return;
      } catch {
        // missing candidate
      }
    }

    await this.closeHandle();
  }

  private async closeHandle(): Promise<void> {
    const prev = this.handle;
    this.handle = null;
    this.archive = null;
    this.activeVersion = null;
    await prev?.close().catch(() => {});
  }
}

export function detectRasterContentType(buf: Buffer): string {
  if (
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    return 'image/jpeg';
  }
  return 'application/octet-stream';
}
