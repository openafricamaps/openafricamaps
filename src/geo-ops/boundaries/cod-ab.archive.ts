import { assertSafeExternalUrl } from '../../common/utils/safe-url.util';
import { toAreaRows, type AreaRow } from './cod-ab.parser';
import { findCodAbArchiveUrl } from './cod-ab.source';
import { fetchWithTimeout } from './fetch-with-timeout';
import { readZip, type ZipEntry } from './zip-reader';

const DOWNLOAD_TIMEOUT_MS = 300000;
const MAX_ARCHIVE_BYTES = 150 * 1024 * 1024; // 150 MiB

type Log = (msg: string) => Promise<void>;

/** Télécharge et décompresse l'archive COD-AB d'un pays ; `null` si indisponible. */
export async function downloadCodAb(
  iso3: string,
  log: Log,
): Promise<ZipEntry[] | null> {
  const archiveUrl = await findCodAbArchiveUrl(iso3);
  if (!archiveUrl) return null;

  const safeUrl = assertSafeExternalUrl(archiveUrl);
  await log(`Téléchargement de l'archive GeoJSON COD-AB...`);
  const resp = await fetchWithTimeout(safeUrl, DOWNLOAD_TIMEOUT_MS);
  if (!resp.ok) return null;

  const contentLength = Number(resp.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_ARCHIVE_BYTES) {
    throw new Error(
      `Archive COD-AB trop volumineuse (${contentLength} octets > ${MAX_ARCHIVE_BYTES})`,
    );
  }

  const archive = await readBoundedBuffer(resp, MAX_ARCHIVE_BYTES);
  await log(
    `Archive reçue (${Math.round(archive.length / 1024)} Ko). Analyse des niveaux...`,
  );
  return readZip(archive);
}

async function readBoundedBuffer(
  resp: Response,
  maxBytes: number,
): Promise<Buffer> {
  if (!resp.body) {
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error(
        `Réponse distante trop volumineuse (> ${maxBytes} octets)`,
      );
    }
    return buf;
  }
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(
        `Réponse distante trop volumineuse (> ${maxBytes} octets)`,
      );
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}

/** Niveaux ADM1..ADMmax consécutifs présents dans l'archive (arrêt au premier manquant). */
export function parseLevels(
  entries: ZipEntry[],
  maxLevel: number,
): Array<{ level: number; rows: AreaRow[] }> {
  const levels: Array<{ level: number; rows: AreaRow[] }> = [];
  for (let level = 1; level <= maxLevel; level++) {
    const entry = entries.find((x) =>
      new RegExp(`admin${level}\\.geojson$`, 'i').test(x.name),
    );
    if (!entry) break;
    const rows = toAreaRows(JSON.parse(entry.data.toString('utf8')), level);
    if (rows.length === 0) break;
    levels.push({ level, rows });
  }
  return levels;
}
