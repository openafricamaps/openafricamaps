import type { SentPosition } from '@contract';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { api, useSession } from '@/state/session';
import { sendLive } from './live';

/**
 * Les positions du chauffeur. Chacune attend ici d'être reçue par le serveur :
 * une coupure de réseau ne fait pas de trou dans la course, donc pas de faux
 * prix. La file survit à la fermeture de l'application.
 */
const BATCH = 200;
/** Trois heures à une position toutes les deux secondes. */
const MAX = 5_400;
const SAVE_EVERY_MS = 5_000;

export const useTrack = create<{ waiting: number }>(() => ({ waiting: 0 }));

let queue: SentPosition[] = [];
let owner: string | null = null;
let savedAt = 0;
let sending: Promise<boolean> | null = null;

const keyOf = (user: string) => `track:${user}`;
const count = () => useTrack.setState({ waiting: queue.length });

function save(now = Date.now()): void {
  if (!owner) return;
  savedAt = now;
  void AsyncStorage.setItem(keyOf(owner), JSON.stringify(queue)).catch(() => undefined);
}

/** À l'ouverture : reprend ce que la dernière fermeture a laissé. */
export async function restoreTrack(user: string): Promise<void> {
  if (owner === user) return;
  owner = user;
  queue = [];
  const saved = await AsyncStorage.getItem(keyOf(user)).catch(() => null);
  try {
    const old = saved ? (JSON.parse(saved) as SentPosition[]) : [];
    queue = [...old, ...queue];
  } catch {
    // Un fichier abîmé ne doit pas empêcher de travailler.
  }
  count();
}

export function pushPosition(position: SentPosition): void {
  queue.push(position);
  if (queue.length > MAX) queue = queue.slice(-MAX);
  count();
  if (position.at - savedAt > SAVE_EVERY_MS) save(position.at);
  void flushTrack();
}

/** Vide la file. Vrai si le serveur a tout reçu. */
export function flushTrack(): Promise<boolean> {
  sending ??= empty().finally(() => {
    sending = null;
  });
  return sending;
}

async function empty(): Promise<boolean> {
  while (queue.length > 0) {
    if (!useSession.getState().session) return false;
    const points = queue.slice(0, BATCH);
    const batch = { sentAt: Date.now(), points };
    const answer = await sendLive(batch);
    // Trop vite, ou refusé : le lot reste, et repart au prochain passage.
    if (answer && !answer.ok && answer.code !== 'INVALID_INPUT') return false;
    if (!answer) {
      try {
        await api.post('/driver/positions', batch);
      } catch {
        save();
        return false;
      }
    }
    const last = points.at(-1)!.at;
    queue = queue.filter((point) => point.at > last);
    count();
    save();
  }
  return true;
}
