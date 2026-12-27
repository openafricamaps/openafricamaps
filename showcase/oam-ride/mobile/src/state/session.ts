import type { Me, Session } from '@contract';
import { create } from 'zustand';
import { ApiError, call, type Query } from '@/lib/api';
import { vault } from '@/lib/storage';

const KEY = 'session';

interface SessionState {
  /** `undefined` tant que le téléphone n'a pas été lu. */
  session: Session | null | undefined;
  open: (session: Session) => Promise<void>;
  close: () => Promise<void>;
  restore: () => Promise<void>;
  rename: (user: Me) => Promise<void>;
}

export const useSession = create<SessionState>((set, get) => ({
  session: undefined,
  open: async (session) => {
    set({ session });
    await vault.set(KEY, JSON.stringify(session));
  },
  close: async () => {
    const { session } = get();
    set({ session: null });
    await vault.remove(KEY);
    // Le serveur oublie aussi cet appareil. Sans réseau, le jeton expirera seul.
    if (session) {
      await call('POST', '/auth/logout', { body: { refreshToken: session.refreshToken } }).catch(
        () => undefined,
      );
    }
  },
  restore: async () => {
    const saved = await vault.get(KEY).catch(() => null);
    try {
      set({ session: saved ? (JSON.parse(saved) as Session) : null });
    } catch {
      set({ session: null });
    }
  },
  rename: async (user) => {
    const { session } = get();
    if (!session) return;
    const next = { ...session, user };
    set({ session: next });
    await vault.set(KEY, JSON.stringify(next));
  },
}));

export const useUser = () => useSession((state) => state.session?.user ?? null);

let renewal: Promise<Session> | null = null;

/** Un jeton neuf. Dix écrans qui le demandent ensemble n'en font qu'un. */
export function renew(): Promise<Session> {
  renewal ??= (async () => {
    const { session, open, close } = useSession.getState();
    if (!session) throw new ApiError(401, 'SIGNED_OUT', 'Connectez-vous.');
    try {
      const next = await call<Session>('POST', '/auth/refresh', {
        body: { refreshToken: session.refreshToken },
      });
      await open(next);
      return next;
    } catch (error) {
      // Un refus ferme la session. Une coupure, non : on réessaiera.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) await close();
      throw error;
    }
  })().finally(() => {
    renewal = null;
  });
  return renewal;
}

/** Le jeton du moment, renouvelé s'il est près d'expirer. */
export async function accessToken(): Promise<string> {
  const { session } = useSession.getState();
  if (!session) throw new ApiError(401, 'SIGNED_OUT', 'Connectez-vous.');
  return session.accessExpiresAt - Date.now() > 20_000
    ? session.accessToken
    : (await renew()).accessToken;
}

async function send<T>(method: string, path: string, options: { body?: unknown; query?: Query } = {}) {
  const token = await accessToken();
  try {
    return await call<T>(method, path, { ...options, token });
  } catch (error) {
    // L'heure du téléphone peut être fausse : le serveur a le dernier mot.
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    const { accessToken: next } = await renew();
    return call<T>(method, path, { ...options, token: next });
  }
}

export const api = {
  get: <T>(path: string, query?: Query) => send<T>('GET', path, { query }),
  post: <T>(path: string, body: unknown = {}) => send<T>('POST', path, { body }),
  put: <T>(path: string, body: unknown = {}) => send<T>('PUT', path, { body }),
  patch: <T>(path: string, body: unknown = {}) => send<T>('PATCH', path, { body }),
};
