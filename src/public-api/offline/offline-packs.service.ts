import { readdir, readFile, stat } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import type { OfflinePackMeta } from '../../geo-ops/offline/offline-pack.builder';
import { dataPath } from '../../tools/data-dir';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

const VALID_PACK_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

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

  async resolveDownload(
    rawId: string,
  ): Promise<{ meta: OfflinePackMeta; filePath: string; size: number }> {
    const id = rawId.trim().toLowerCase();
    if (!VALID_PACK_ID.test(id)) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Invalid offline pack identifier "${rawId}".`,
        'id',
      );
    }

    const metaPath = dataPath('offline', `${id}.meta.json`);
    let meta: OfflinePackMeta;
    try {
      meta = JSON.parse(await readFile(metaPath, 'utf8')) as OfflinePackMeta;
    } catch {
      throw PublicApiError.notFound(`Offline pack "${id}" was not found.`);
    }

    const filePath = dataPath('offline', `${id}.pmtiles`);
    let fileStat: Awaited<ReturnType<typeof stat>>;
    try {
      fileStat = await stat(filePath);
    } catch {
      throw PublicApiError.notFound(
        `Offline pack archive "${id}.pmtiles" is missing.`,
      );
    }

    return { meta, filePath, size: fileStat.size };
  }
}
