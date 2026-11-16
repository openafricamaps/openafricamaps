import { toAreaRows, type AreaRow } from './cod-ab.parser';
import { findCodAbArchiveUrl } from './cod-ab.source';
import { fetchWithTimeout } from './fetch-with-timeout';
import { readZip, type ZipEntry } from './zip-reader';

const DOWNLOAD_TIMEOUT_MS = 300000;

type Log = (msg: string) => Promise<void>;

/** Télécharge et décompresse l'archive COD-AB d'un pays ; `null` si indisponible. */
export async function downloadCodAb(
  iso3: string,
  log: Log,
): Promise<ZipEntry[] | null> {
  const archiveUrl = await findCodAbArchiveUrl(iso3);
  if (!archiveUrl) return null;

  await log(`Téléchargement de l'archive GeoJSON COD-AB...`);
  const resp = await fetchWithTimeout(archiveUrl, DOWNLOAD_TIMEOUT_MS);
  if (!resp.ok) return null;

  const archive = Buffer.from(await resp.arrayBuffer());
  await log(
    `Archive reçue (${Math.round(archive.length / 1024)} Ko). Analyse des niveaux...`,
  );
  return readZip(archive);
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
