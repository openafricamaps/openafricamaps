import { OfflineMaps, type OfflineArea } from '@openafricamaps/react-native/offline';
import { create } from 'zustand';
import { oam } from './oam';

/** Le pack hors connexion de Bamako, dans le téléphone. */
export const offlineAvailable = true;

let maps: OfflineMaps | null = null;
const store = () => (maps ??= new OfflineMaps(oam));

interface Offline {
  area: OfflineArea | null;
  /** De 0 à 1 pendant le téléchargement. */
  progress: number | null;
}
export const useOffline = create<Offline>(() => ({ area: null, progress: null }));

export async function findArea(): Promise<void> {
  const [area] = await store().installed();
  useOffline.setState({ area: area ?? null });
}

export async function findPack() {
  const { data } = await oam.offlinePacks();
  return data.find(({ id }) => id.includes('bamako')) ?? null;
}

let abort: AbortController | null = null;

export async function downloadArea(): Promise<void> {
  const pack = await findPack();
  if (!pack) throw new Error('Aucun pack pour Bamako');
  abort = new AbortController();
  useOffline.setState({ progress: 0 });
  try {
    const area = await store().download(pack, {
      lang: 'fr',
      signal: abort.signal,
      onProgress: (progress) => useOffline.setState({ progress }),
    });
    useOffline.setState({ area });
  } finally {
    useOffline.setState({ progress: null });
  }
}

export const stopDownload = () => abort?.abort();

export async function removeArea(): Promise<void> {
  const { area } = useOffline.getState();
  if (!area) return;
  await store().delete(area.pack.id);
  useOffline.setState({ area: null });
}

/** Le style enregistré, pour la carte sans réseau. */
export const offlineStyle = (area: OfflineArea | null, dark: boolean): string | null =>
  area ? area.style(dark ? 'dark' : 'light') : null;
