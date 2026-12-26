import {
  OamClient,
  type OamMapTheme,
  type OfflinePack,
} from '@openafricamaps/sdk';
import { OfflineArea } from './area';
import { OfflineDownloadError, type OfflineDriver } from './driver';
import { fontsOf, LETTER_RANGES, type StyleDocument } from './letters';

export interface OfflineDownloadOptions {
  /** Default `light` and `dark`. */
  themes?: readonly OamMapTheme[];
  /** Language of the names on the map. */
  lang?: string;
  /** From 0 to 1. */
  onProgress?: (done: number) => void;
  /** Stops the download; what was received is kept. */
  signal?: AbortSignal;
}

/** Folders being written, by any instance. */
const running = new Set<string>();

/** Small files asked for at the same time. */
const TOGETHER = 6;

/** `OfflineMaps` without the native modules. */
export class OfflineMapsBase {
  private readonly root: string;
  private readonly fonts: string;
  /** Without the key: addresses are written on the device. */
  private readonly addresses: OamClient;

  constructor(
    readonly client: OamClient,
    private readonly driver: OfflineDriver,
  ) {
    this.root = `${driver.directory.replace(/\/+$/, '')}/openafricamaps`;
    this.fonts = `${this.root}/fonts`;
    this.addresses = new OamClient({ baseUrl: client.baseUrl });
  }

  /**
   * Downloads a pack, or replaces the version on the device. The previous
   * version keeps working until the new one is complete.
   *
   * The first download also brings the letters of the map, about 3 MB, which
   * the other packs share.
   */
  async download(
    pack: OfflinePack,
    options: OfflineDownloadOptions = {},
  ): Promise<OfflineArea> {
    const { driver, addresses } = this;
    const { signal, lang, themes = ['light', 'dark'] } = options;
    const target = this.folder(pack.id);
    const work = `${this.root}/downloads/${pack.id}`;
    if (running.has(work)) {
      throw new Error(`"${pack.id}" is already being downloaded.`);
    }
    running.add(work);
    try {
      stopIfAsked(signal);
      await driver.makeDirectory(work);
      const total = pack.sizeBytes + (pack.search?.sizeBytes ?? 0);
      const progress = (bytes: number) =>
        options.onProgress?.(Math.min(1, bytes / total));

      const map = `${work}/${pack.sha256}.pmtiles`;
      await this.file(
        addresses.offlinePackDownloadUrl(pack.id),
        map,
        pack.sha256,
        progress,
        signal,
      );
      progress(pack.sizeBytes);
      const search = pack.search && `${work}/${pack.search.sha256}.sqlite`;
      if (pack.search && search) {
        await this.file(
          addresses.offlinePackSearchUrl(pack.id),
          search,
          pack.search.sha256,
          (bytes) => progress(pack.sizeBytes + bytes),
          signal,
        );
      }

      const ready = `${work}/ready`;
      await driver.remove(ready);
      await driver.makeDirectory(ready);
      for (const theme of themes) {
        await this.style(theme, lang, ready, pack.id, signal);
      }
      stopIfAsked(signal);
      await driver.move(map, `${ready}/map.pmtiles`);
      if (search) await driver.move(search, `${ready}/search.sqlite`);
      await driver.writeText(`${ready}/pack.json`, JSON.stringify(pack));

      await driver.makeDirectory(`${this.root}/packs`);
      await driver.remove(target);
      await driver.move(ready, target);
      await driver.remove(work);
      progress(total);
    } finally {
      running.delete(work);
    }
    const area = await this.read(target);
    if (!area) throw new Error(`"${pack.id}" could not be read back.`);
    return area;
  }

  /** Areas ready to use on this device. */
  async installed(): Promise<OfflineArea[]> {
    const names = await this.driver.list(`${this.root}/packs`);
    const areas = await Promise.all(
      [...names].sort().map((name) => this.read(`${this.root}/packs/${name}`)),
    );
    return areas.filter((area) => area !== null);
  }

  /** Close the area first if it was searched. */
  async delete(id: string): Promise<void> {
    await this.driver.remove(this.folder(id));
    await this.driver.remove(`${this.root}/downloads/${id}`);
  }

  private folder(id: string): string {
    // The id comes from the server and becomes a folder name.
    if (!/^\w[\w.-]*$/.test(id)) throw new Error(`Invalid pack id: "${id}".`);
    return `${this.root}/packs/${id}`;
  }

  private async read(folder: string): Promise<OfflineArea | null> {
    const { driver } = this;
    if (!(await driver.exists(`${folder}/pack.json`))) return null;
    const pack = JSON.parse(
      await driver.readText(`${folder}/pack.json`),
    ) as OfflinePack;
    const styles = new Map<OamMapTheme, StyleDocument>();
    for (const name of await driver.list(folder)) {
      const theme = /^style-(\w+)\.json$/.exec(name)?.[1];
      if (!theme) continue;
      styles.set(
        theme as OamMapTheme,
        JSON.parse(await driver.readText(`${folder}/${name}`)) as StyleDocument,
      );
    }
    return new OfflineArea(pack, driver, folder, this.fonts, styles);
  }

  /** Downloads what is missing of a large file, then checks its fingerprint. */
  private async file(
    url: string,
    path: string,
    sha256: string,
    onBytes: (bytes: number) => void,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      // Already there when an earlier attempt stopped after this file.
      if (!(await this.driver.exists(path))) {
        const headers = this.headersFor(url);
        await this.driver.download(url, path, { headers, onBytes, signal });
      }
      stopIfAsked(signal);
      if ((await this.driver.sha256(path)) === sha256) return;
      // Damaged, or the pack was rebuilt meanwhile: once more from the start.
      await this.driver.remove(path);
    }
    throw new OfflineDownloadError(
      'The file received is not the one announced. Read the list of packs again.',
    );
  }

  private async style(
    theme: OamMapTheme,
    lang: string | undefined,
    folder: string,
    packId: string,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const path = `${folder}/style-${theme}.json`;
    await this.small(this.addresses.styleUrl(theme, { lang }), path, signal);
    const style = JSON.parse(await this.driver.readText(path)) as StyleDocument;
    if (style.sprite) {
      for (const end of ['.json', '.png', '@2x.json', '@2x.png']) {
        const sprite = `${folder}/sprite-${theme}${end}`;
        await this.small(`${style.sprite}${end}`, sprite, signal);
      }
    }
    // The pack holds the basemap; the administrative boundaries stay online.
    const { tiles: _tiles, ...basemap } = style.sources.basemap;
    const layers = style.layers.filter(
      ({ source }) => source === undefined || source === 'basemap',
    );
    await this.driver.writeText(
      path,
      JSON.stringify({ ...style, sources: { basemap }, layers }),
    );
    await this.letters(style.glyphs, fontsOf(layers), packId, signal);
  }

  /**
   * The map engine leaves out every name of a tile when it cannot read one of
   * these files, so a range the server does not have becomes an empty file.
   */
  private async letters(
    template: string,
    fonts: ReadonlySet<string>,
    packId: string,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const { driver } = this;
    const missing: Array<{ font: string; range: string }> = [];
    for (const font of fonts) {
      const folder = `${this.fonts}/${font}`;
      await driver.makeDirectory(folder);
      const present = new Set(await driver.list(folder));
      for (const range of LETTER_RANGES) {
        if (!present.has(`${range}.pbf`)) missing.push({ font, range });
      }
    }
    for (let i = 0; i < missing.length; i += TOGETHER) {
      await Promise.all(
        missing.slice(i, i + TOGETHER).map(async ({ font, range }) => {
          const url = template
            .replace('{fontstack}', encodeURIComponent(font))
            .replace('{range}', range);
          // Renamed once complete: a cut must not leave half a file.
          const path = `${this.fonts}/${font}/${range}.pbf`;
          const part = `${path}.${packId}.part`;
          await this.small(url, part, signal, { orEmpty: true });
          await driver.move(part, path);
        }),
      );
    }
  }

  private async small(
    url: string,
    path: string,
    signal: AbortSignal | undefined,
    { orEmpty = false } = {},
  ): Promise<void> {
    stopIfAsked(signal);
    const status = await this.driver.fetchFile(url, path, this.headersFor(url));
    if (status >= 200 && status < 300) return;
    if (orEmpty && status === 404) {
      await this.driver.writeText(path, '');
      return;
    }
    throw new OfflineDownloadError(`HTTP ${status} for ${url}`, status);
  }

  /** The key goes to this server only: letters may come from another one. */
  private headersFor(url: string): Record<string, string> {
    const { apiKey, baseUrl } = this.client;
    const server = /^https?:\/\/[^/]+\//i.exec(baseUrl)?.[0];
    return apiKey && server && url.startsWith(server)
      ? { Authorization: `Bearer ${apiKey}` }
      : {};
  }
}

function stopIfAsked(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new OfflineDownloadError('Stopped.');
}
