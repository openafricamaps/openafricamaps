import { readdir, readFile, stat } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import type { OfflinePackMeta } from '../../geo-ops/offline/offline-pack.builder';
import { dataPath } from '../../tools/data-dir';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

const VALID_PACK_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** A file of a pack, ready to be served. */
export interface OfflinePackFile {
  path: string;
  size: number;
  etag: string;
  downloadName: string;
}

@Injectable()
export class OfflinePacksService {
  async listPacks(): Promise<OfflinePackMeta[]> {
    const dir = dataPath('offline');
    let entries: string[];
    try {
      entries = await readdir(dir);
    } catch {
      return [];
    }

    const packs: OfflinePackMeta[] = [];
    for (const entry of entries) {
      if (!entry.endsWith('.meta.json')) continue;
      try {
        const raw = await readFile(dataPath('offline', entry), 'utf8');
        const parsed = JSON.parse(raw) as OfflinePackMeta;
        if (
          parsed &&
          typeof parsed.id === 'string' &&
          VALID_PACK_ID.test(parsed.id)
        ) {
          packs.push(parsed);
        }
      } catch {
        // Ignore unreadable metadata file
      }
    }

    return packs.sort((a, b) => a.id.localeCompare(b.id));
  }

  /** The PMTiles archive of a pack. */
  async resolveDownload(rawId: string): Promise<OfflinePackFile> {
    const meta = await this.readPack(rawId);
    return packFile(`${meta.id}.pmtiles`, meta.sha256);
  }

  /** The SQLite search database of a pack; 404 when it was built without one. */
  async resolveSearch(rawId: string): Promise<OfflinePackFile> {
    const meta = await this.readPack(rawId);
    if (!meta.search) {
      throw PublicApiError.notFound(
        `Offline pack "${meta.id}" has no search database. Rebuild it with \`oam offline-pack\`.`,
      );
    }
    return packFile(`${meta.id}.search.sqlite`, meta.search.sha256);
  }

  private async readPack(rawId: string): Promise<OfflinePackMeta> {
    const id = rawId.trim().toLowerCase();
    if (!VALID_PACK_ID.test(id)) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Invalid offline pack identifier "${rawId}".`,
        'id',
      );
    }
    try {
      const raw = await readFile(
        dataPath('offline', `${id}.meta.json`),
        'utf8',
      );
      // File names derive from the validated id, never from the file contents.
      return { ...(JSON.parse(raw) as OfflinePackMeta), id };
    } catch {
      throw PublicApiError.notFound(`Offline pack "${id}" was not found.`);
    }
  }
}

async function packFile(
  fileName: string,
  sha256: string,
): Promise<OfflinePackFile> {
  const path = dataPath('offline', fileName);
  try {
    const { size } = await stat(path);
    return { path, size, etag: `"${sha256}"`, downloadName: fileName };
  } catch {
    throw PublicApiError.notFound(
      `Offline pack archive "${fileName}" is missing.`,
    );
  }
}
