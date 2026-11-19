import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { open, stat, type FileHandle } from 'fs/promises';
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';
import { readBasemapMeta, type BasemapMeta } from '../../tools/basemap-meta';
import { BASEMAP_FILE, dataPath } from '../../tools/data-dir';
import { currentVersion } from '../../tools/versioned-dir';

/** How often `data/tiles/current` is re-read to pick up a new basemap. */
const REFRESH_MS = 15_000;

/** Reads byte ranges of a local PMTiles file. */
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

export interface OpenBasemap {
  version: string;
  meta: BasemapMeta;
  handle: FileHandle;
  archive: PMTiles;
}

export interface BasemapTile {
  /** Uncompressed Mapbox Vector Tile. */
  data: Buffer;
  /** Basemap version, usable as an ETag. */
  version: string;
}

/**
 * Serves tiles from the basemap built by the worker (BUILD_TILES):
 * `data/tiles/<version>/basemap.pmtiles`, the version being the one named in
 * `data/tiles/current`. `meta.json` beside it says which provider built it.
 *
 * When the worker publishes a new version, the reader opens it on its next
 * refresh and closes the old file: no restart, no downtime.
 */
@Injectable()
export class BasemapReader implements OnModuleDestroy {
  private readonly logger = new Logger(BasemapReader.name);
  private current: OpenBasemap | null = null;
  private checkedAt = 0;
  private opening: Promise<OpenBasemap | null> | null = null;

  /** The basemap in service, or null when none has been built yet. */
  async basemap(): Promise<OpenBasemap | null> {
    if (Date.now() - this.checkedAt < REFRESH_MS) return this.current;
    this.opening ??= this.refresh().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  async tile(z: number, x: number, y: number): Promise<BasemapTile | null> {
    const basemap = await this.basemap();
    if (!basemap) return null;
    const response = await basemap.archive.getZxy(z, x, y);
    if (!response) return null;
    return { data: Buffer.from(response.data), version: basemap.version };
  }

  /** Returns path, version and byte size of the active basemap PMTiles archive. */
  async fileInfo(): Promise<{
    path: string;
    version: string;
    size: number;
  } | null> {
    const active = await this.basemap();
    if (!active) return null;
    const path = dataPath('tiles', active.version, BASEMAP_FILE);
    try {
      const info = await stat(path);
      return { path, version: active.version, size: info.size };
    } catch {
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.current?.handle.close();
  }

  private async refresh(): Promise<OpenBasemap | null> {
    this.checkedAt = Date.now();
    const version = await currentVersion(dataPath('tiles'));
    if (!version || version === this.current?.version) return this.current;

    let handle: FileHandle | null = null;
    try {
      const versionDir = dataPath('tiles', version);
      const meta = await readBasemapMeta(versionDir);
      handle = await open(dataPath('tiles', version, BASEMAP_FILE), 'r');
      const archive = new PMTiles(new LocalFileSource(handle, version));
      await archive.getHeader();
      const previous = this.current;
      this.current = { version, meta, handle, archive };
      handle = null;
      this.logger.log(
        `Serving basemap version ${version} (${meta.provider}, ${meta.schema}).`,
      );
      // Requests already reading the old file finish within milliseconds.
      if (previous) {
        setTimeout(() => void previous.handle.close(), 30_000).unref();
      }
    } catch (error) {
      await handle?.close();
      this.logger.error(
        `Basemap ${version} cannot be opened: ${String(error)}`,
      );
    }
    return this.current;
  }
}
