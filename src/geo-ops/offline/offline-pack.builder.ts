import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rename, stat, writeFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import {
  BASEMAP_FILE,
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../tools/data-dir';
import { runTool } from '../../tools/tool-runner';
import { currentVersion } from '../../tools/versioned-dir';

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
    const fileName = `${id}.pmtiles`;
    const inputRel = relativeDataPath(
      'tiles',
      activeTilesVersion,
      BASEMAP_FILE,
    );
    const outputRel = relativeDataPath('offline', fileName);
    const outputAbs = dataPath('offline', fileName);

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

    const [fileStat, sha256] = await Promise.all([
      stat(outputAbs),
      sha256File(outputAbs),
    ]);

    const meta: OfflinePackMeta = {
      id,
      name: options.name?.trim() || id,
      ...(options.countryCode
        ? { countryCode: options.countryCode.trim().toUpperCase() }
        : {}),
      bbox: [west, south, east, north],
      maxzoom,
      sizeBytes: fileStat.size,
      sha256,
      createdAt: new Date().toISOString(),
      fileName,
    };

    const metaPath = dataPath('offline', `${id}.meta.json`);
    const tmpPath = `${metaPath}.tmp.${process.pid}`;
    await writeFile(tmpPath, JSON.stringify(meta, null, 2), 'utf8');
    await rename(tmpPath, metaPath);

    return meta;
  }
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
