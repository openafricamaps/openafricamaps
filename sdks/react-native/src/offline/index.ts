import type { OamClient } from '@openafricamaps/sdk';
import { OfflineMapsBase } from './maps';
import { nativeDriver } from './native';

/**
 * Downloads offline packs and finds the ones already on the device, on Android
 * and iOS.
 *
 * ```ts
 * const maps = new OfflineMaps(oam);
 * const [pack] = (await oam.offlinePacks()).data;
 * const area = await maps.download(pack, { lang: 'fr', onProgress: show });
 * <OamMap client={oam} center={area.center} mapStyle={area.style()} />
 * await area.search('pharmacie', { near: position });
 * ```
 */
export class OfflineMaps extends OfflineMapsBase {
  /**
   * Everything goes to `openafricamaps/` in `directory`, the documents of the
   * app by default.
   */
  constructor(client: OamClient, directory?: string) {
    super(client, nativeDriver(directory));
  }
}

export { OfflineArea, type OfflineResult } from './area';
export { OfflineDownloadError } from './driver';
export type { OfflineDownloadOptions } from './maps';
