import type { OamSuggestion } from '@openafricamaps/react-native';
import { create } from 'zustand';

/**
 * `OfflineMaps` écrit des fichiers et ouvre une base SQLite : un navigateur n'a
 * ni l'un ni l'autre. Ici, tout répond « rien d'enregistré ».
 */
export const offlineAvailable = false;

interface Area {
  suggest: (text: string) => Promise<OamSuggestion[]>;
  pack: { name: string };
}
export const useOffline = create<{ area: Area | null; progress: number | null }>(() => ({
  area: null,
  progress: null,
}));

export const findArea = async (): Promise<void> => undefined;
export const findPack = async () => null as { sizeBytes: number; search?: { sizeBytes: number } } | null;
export const downloadArea = async (): Promise<void> => undefined;
export const stopDownload = (): void => undefined;
export const removeArea = async (): Promise<void> => undefined;
export const offlineStyle = (_area: Area | null, _dark: boolean): string | null => null;
