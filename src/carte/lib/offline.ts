import { applicationKept } from './keep-offline';
import type { OfflinePack } from '@openafricamaps/sdk';
import { addProtocol, type StyleSpecification } from 'maplibre-gl';
import { FileSource, PMTiles, Protocol } from 'pmtiles';
import { erase, read, readAll, write } from './database';
import { oam, SERVICE_URL, dataLang } from './oam';
import type { OfflineSearch } from './offline-search';
import { createStore } from './store';
import { tr } from './i18n';

export interface SavedPack {
  meta: OfflinePack;
  tiles: Blob;
  search: Blob | null;
  styles: Record<'light' | 'dark', StyleSpecification>;
  savedAt: string;
}

interface OpenPack {
  pack: SavedPack;
  search: OfflineSearch | null;
}

/** The downloaded map in use; null while the service is used. */
export const openedPack = createStore<OpenPack | null>(null);

const LOCAL = 'oamlocal://';
const FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
/** Latin with the letters of African languages, Arabic, N'Ko and punctuation. */
const GLYPH_RANGES = ['0-255', '256-511', '512-767', '1536-1791', '1792-2047', '8192-8447'];
const CHECKSUM_LIMIT = 400_000_000;

/** Without "http://": MapLibre rewrites an address that holds two protocols. */
const assetKey = (url: string) => url.replace(/^https?:\/\//, '');

const pmtiles = new Protocol();
addProtocol('pmtiles', pmtiles.tile);
addProtocol('oamlocal', async ({ url }) => {
  const blob = await read<Blob>('assets', assetKey(decodeURI(url.slice(LOCAL.length))));
  // An empty glyph file is valid: the letters are left out, the map stays.
  if (!blob) return { data: new ArrayBuffer(0) };
  return { data: url.endsWith('.json') ? JSON.parse(await blob.text()) : await blob.arrayBuffer() };
});

export const savedPacks = () => readAll<SavedPack>('packs');

export async function downloadPack(meta: OfflinePack, onProgress: (ratio: number) => void): Promise<void> {
  const total = meta.sizeBytes + (meta.search?.sizeBytes ?? 0);
  let received = 0;
  const count = (size: number) => onProgress(Math.min(1, (received += size) / total));

  const tiles = await fetchFile(oam().offlinePackDownloadUrl(meta.id), meta.sizeBytes, meta.sha256, count);
  const search = meta.search
    ? await fetchFile(oam().offlinePackSearchUrl(meta.id), meta.search.sizeBytes, meta.search.sha256, count)
    : null;
  const [light, dark] = await Promise.all([saveStyle('light'), saveStyle('dark')]);
  const pack: SavedPack = { meta, tiles, search, styles: { light, dark }, savedAt: new Date().toISOString() };
  await write('packs', meta.id, pack);
  // Asks the browser not to clear the maps when space runs low.
  await navigator.storage?.persist?.();
  await applicationKept();
}

export async function deletePack(id: string): Promise<void> {
  if (openedPack.get()?.pack.meta.id === id) closePack();
  await erase('packs', id);
}

export async function openPack(pack: SavedPack): Promise<void> {
  let search: OfflineSearch | null = null;
  if (pack.search) {
    const { openOfflineSearch } = await import('./offline-search');
    search = await openOfflineSearch(await pack.search.arrayBuffer());
  }
  closePack();
  pmtiles.add(new PMTiles(new FileSource(new File([pack.tiles], archiveName(pack)))));
  openedPack.set({ pack, search });
}

export function closePack(): void {
  openedPack.get()?.search?.close();
  openedPack.set(null);
}

/** The style of the service, reading its tiles and letters from this device. */
export function offlineStyle({ meta, styles, ...rest }: SavedPack, theme: 'light' | 'dark'): StyleSpecification {
  const style = styles[theme];
  const { sprite } = style;
  return {
    ...style,
    glyphs: `${LOCAL}${assetKey(style.glyphs ?? '')}`,
    ...(typeof sprite === 'string' ? { sprite: `${LOCAL}${assetKey(sprite)}` } : {}),
    sources: {
      basemap: {
        type: 'vector',
        url: `pmtiles://${archiveName({ meta, ...rest })}`,
        attribution: '© OpenStreetMap · Protomaps',
      },
    },
    // Administrative boundaries come from the database: they are not in packs.
    layers: style.layers.filter((layer) => !('source' in layer) || layer.source === 'basemap'),
  };
}

const archiveName = ({ meta, savedAt }: Pick<SavedPack, 'meta' | 'savedAt'>) =>
  `${meta.id}-${Date.parse(savedAt)}.pmtiles`;

async function fetchFile(url: string, size: number, sha256: string, onChunk: (size: number) => void): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(tr('The download failed. Try again.', 'Le téléchargement a échoué. Réessayez.'));
  const chunks: BlobPart[] = [];
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value);
    onChunk(part.value.byteLength);
  }
  const blob = new Blob(chunks);
  if (blob.size !== size || !(await matches(blob, sha256))) {
    throw new Error(tr('The file received is incomplete or damaged. Start the download again.', 'Le fichier reçu est incomplet ou abîmé. Relancez le téléchargement.'));
  }
  return blob;
}

async function matches(blob: Blob, sha256: string): Promise<boolean> {
  // Browsers only compute checksums on https or localhost, and in memory.
  if (!globalThis.crypto?.subtle || blob.size > CHECKSUM_LIMIT) return true;
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('') === sha256;
}

async function saveStyle(theme: 'light' | 'dark'): Promise<StyleSpecification> {
  const url = oam().styleUrl(theme, { lang: dataLang() });
  const style = (await (await fetchOk(url)).json()) as StyleSpecification;
  const glyphs = style.glyphs ?? '';
  const files = FONTS.flatMap((font) =>
    GLYPH_RANGES.map((range) => glyphs.replace('{fontstack}', font).replace('{range}', range)),
  );
  if (typeof style.sprite === 'string') {
    for (const suffix of ['.json', '.png', '@2x.json', '@2x.png']) files.push(`${style.sprite}${suffix}`);
  }
  await Promise.all(
    files.map(async (file) => {
      const response = await fetch(file);
      if (response.ok) await write('assets', assetKey(file), await response.blob());
    }),
  );
  return style;
}

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(tr(`The map style could not be downloaded from ${SERVICE_URL}.`, `Le style de carte n'a pas pu être téléchargé depuis ${SERVICE_URL}.`));
  return response;
}
