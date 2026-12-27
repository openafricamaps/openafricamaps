import type { ClientEvents, PositionBatch, Ride, ServerEvents } from '@contract';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { accessToken, renew, useSession } from '@/state/session';
import { config } from './config';
import { keepRide, keys, queries } from './queries';

type Live = Socket<ServerEvents, ClientEvents>;

/** `connected` est faux dès la coupure ; l'écran le dit, et rien n'est perdu. */
export const useLive = create<{ connected: boolean; since: number }>(() => ({
  connected: false,
  since: Date.now(),
}));

let socket: Live | null = null;
let comeback: ReturnType<typeof setTimeout> | null = null;
const onConnect = new Set<() => void>();

/** Appelé à chaque connexion, retour de réseau compris. */
export function whenConnected(run: () => void): () => void {
  onConnect.add(run);
  if (socket?.connected) run();
  return () => onConnect.delete(run);
}

const mark = (connected: boolean) => {
  if (useLive.getState().connected !== connected) useLive.setState({ connected, since: Date.now() });
};

function open(): void {
  if (socket) return;
  const live: Live = io(config.apiUrl, {
    transports: ['websocket'],
    // Demandé à chaque connexion : le jeton d'hier ne sert plus.
    auth: (send) => {
      accessToken().then(
        (token) => send({ token }),
        () => send({}),
      );
    },
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 8_000,
  });
  socket = live;

  live.on('connect', () => {
    mark(true);
    // Ce qui a changé pendant la coupure n'a pas été annoncé : on relit.
    void queries.invalidateQueries();
    for (const run of onConnect) run();
  });
  live.on('disconnect', (reason) => {
    mark(false);
    // Le serveur ferme à l'expiration du jeton ; le client ne revient pas seul.
    if (reason === 'io server disconnect') again(live, 300);
  });
  live.on('connect_error', () => {
    mark(false);
    if (live.active) return;
    // Refusé, et non injoignable : le jeton n'est plus bon.
    renew().then(
      () => again(live, 300),
      () => again(live, 5_000),
    );
  });

  live.on('ride', keepRide);
  live.on('position', ({ rideId, position }) => {
    const move = (ride: Ride | null | undefined) =>
      ride?.id === rideId ? { ...ride, driverPosition: position } : ride;
    queries.setQueryData(keys.active, move);
    queries.setQueryData(keys.ride(rideId), move);
  });
  live.on('offer', (offer) => queries.setQueryData(keys.offer, offer));
  live.on('offerClosed', () => queries.setQueryData(keys.offer, null));
  live.on('account', () => {
    void queries.invalidateQueries({ queryKey: keys.driver });
    void queries.invalidateQueries({ queryKey: keys.active });
  });
}

function again(live: Live, delay: number): void {
  if (comeback) clearTimeout(comeback);
  comeback = setTimeout(() => {
    if (socket === live && useSession.getState().session) live.connect();
  }, delay);
}

function close(): void {
  if (comeback) clearTimeout(comeback);
  socket?.disconnect();
  socket = null;
  mark(false);
}

/** Le temps réel suit la session : ouvert avec elle, fermé avec elle. */
export function startLive(): () => void {
  let user: string | null = null;
  const follow = () => {
    const next = useSession.getState().session?.user.id ?? null;
    if (next === user) return;
    user = next;
    close();
    queries.clear();
    if (next) open();
  };
  follow();
  const stop = useSession.subscribe(follow);
  // De retour au premier plan, on n'attend pas le prochain essai.
  const front = AppState.addEventListener('change', (state) => {
    if (state !== 'active' || !socket) return;
    if (!socket.connected) socket.connect();
    else void queries.invalidateQueries({ queryKey: keys.active });
  });
  return () => {
    stop();
    front.remove();
    close();
  };
}

/** Envoie un lot ; `null` si le temps réel est coupé ou ne répond pas. */
export async function sendLive(batch: PositionBatch) {
  if (!socket?.connected) return null;
  try {
    return await socket.timeout(8_000).emitWithAck('positions', batch);
  } catch {
    return null;
  }
}
