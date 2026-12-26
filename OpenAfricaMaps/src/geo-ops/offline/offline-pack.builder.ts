import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rename, rm, stat, writeFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BASEMAP_FILE,
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../tools/data-dir';
import { runTool } from '../../tools/tool-runner';
import { currentVersion } from '../../tools/versioned-dir';
import {
  SEARCH_SCHEMA_VERSION,
  writeSearchDatabase,
  type SearchCounts,
} from './search-database';
import { readSearchEntries } from './search-entries.query';

/** The SQLite search database of a pack (localities, streets, places). */
export interface OfflinePackSearchMeta {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  schemaVersion: number;
  counts: SearchCounts;
}

export interface OfflinePackMeta {
  id: string;
  name: string;
  countryCode?: string;
  bbox: [number, number, number, number];
  maxzoom: number;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  fileName: string;
  /** Absent from packs built before the search database existed. */
  search?: OfflinePackSearchMeta;
}

export interface BuildOfflinePackOptions {
  id: string;
  bbox: [number, number, number, number];
  maxzoom?: number;
  name?: string;
  countryCode?: string;
}

const VALID_PACK_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

@Injectable()
export class OfflinePackBuilder {
  constructor(private readonly prisma: PrismaService) {}

  async build(options: BuildOfflinePackOptions): Promise<OfflinePackMeta> {
    const id = options.id.trim().toLowerCase();
    if (!VALID_PACK_ID.test(id)) {
      throw new Error(
        `Invalid offline pack id "${options.id}" (allowed: lowercase [a-z0-9-], 1-64 chars).`,
      );
    }

    const [west, south, east, north] = options.bbox;
    if (
      !Number.isFinite(west) ||
      !Number.isFinite(south) ||
      !Number.isFinite(east) ||
      !Number.isFinite(north) ||
      west >= east ||
      south >= north ||
      west < -180 ||
      east > 180 ||
      south < -90 ||
      north > 90
    ) {
      throw new Error(`Invalid bounding box: ${options.bbox.join(',')}`);
    }

    const maxzoom = options.maxzoom ?? 14;
    if (!Number.isInteger(maxzoom) || maxzoom < 0 || maxzoom > 16) {
      throw new Error(`Invalid maxzoom: ${maxzoom} (expected 0..16).`);
    }

    const activeTilesVersion = await currentVersion(dataPath('tiles'));
    if (!activeTilesVersion) {
      throw new Error(
        'No active basemap version found in data/tiles/current. Run `oam tiles --wait` first.',
      );
    }

    await ensureDataArea('offline');
    const createdAt = new Date().toISOString();
    const bbox: OfflinePackMeta['bbox'] = [west, south, east, north];
    const fileName = `${id}.pmtiles`;
    const searchFileName = `${id}.search.sqlite`;
    const metaFileName = `${id}.meta.json`;

    // Everything is built under temporary names, then renamed: a failed step
    // leaves the previous version of the pack untouched, and nothing behind.
    const temporary = (name: string) => `${name}.tmp.${process.pid}`;
    const files = [fileName, searchFileName, metaFileName];
    const removeTemporaryFiles = () =>
      Promise.all(
        files.map((name) =>
          rm(dataPath('offline', temporary(name)), { force: true }),
        ),
      );

    await removeTemporaryFiles();
    try {
      const inputRel = relativeDataPath(
        'tiles',
        activeTilesVersion,
        BASEMAP_FILE,
      );
      const outputRel = relativeDataPath('offline', temporary(fileName));
      await runTool({
        tool: 'pmtiles',
        args: (ctx) => [
          'extract',
          ctx.data(inputRel),
          ctx.data(outputRel),
          `--bbox=${west},${south},${east},${north}`,
          `--maxzoom=${maxzoom}`,
        ],
      });

      const counts = await writeSearchDatabase(
        dataPath('offline', temporary(searchFileName)),
        { id, bbox, createdAt },
        (add) => readSearchEntries(this.prisma, bbox, add),
      );

      const [tiles, search] = await Promise.all([
        fingerprint(dataPath('offline', temporary(fileName))),
        fingerprint(dataPath('offline', temporary(searchFileName))),
      ]);
      const meta: OfflinePackMeta = {
        id,
        name: options.name?.trim() || id,
        ...(options.countryCode
          ? { countryCode: options.countryCode.trim().toUpperCase() }
          : {}),
        bbox,
        maxzoom,
        ...tiles,
        createdAt,
        fileName,
        search: {
          fileName: searchFileName,
          ...search,
          schemaVersion: SEARCH_SCHEMA_VERSION,
          counts,
        },
      };
      await writeFile(
        dataPath('offline', temporary(metaFileName)),
        JSON.stringify(meta, null, 2),
        'utf8',
      );

      // The metadata goes last: it announces files that are already in place.
      for (const name of files) {
        await rename(
          dataPath('offline', temporary(name)),
          dataPath('offline', name),
        );
      }
      return meta;
    } finally {
      await removeTemporaryFiles();
    }
  }
}

async function fingerprint(
  filePath: string,
): Promise<{ sizeBytes: number; sha256: string }> {
  const [{ size }, sha256] = await Promise.all([
    stat(filePath),
    sha256File(filePath),
  ]);
  return { sizeBytes: size, sha256 };
}

function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}
