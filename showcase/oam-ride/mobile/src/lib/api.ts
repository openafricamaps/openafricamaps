import type { ApiFailure } from '@contract';
import { config } from './config';

/** Refus du serveur, ou absence de réponse (`OFFLINE`). `message` se montre tel quel. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const isOffline = (error: unknown) => error instanceof ApiError && error.code === 'OFFLINE';

export const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Quelque chose n’a pas marché. Réessayez.';

export type Query = Record<string, string | number | boolean | null | undefined>;

/** Un appel, sans session. `session.ts` ajoute le jeton et le renouvelle. */
export async function call<T>(
  method: string,
  path: string,
  { body, query, token }: { body?: unknown; query?: Query; token?: string } = {},
): Promise<T> {
  const url = new URL(config.apiUrl + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) url.searchParams.set(key, String(value));
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20_000);
  try {
    const response = await fetch(url.toString(), {
      method,
      signal: abort.signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 204) return undefined as T;
    const data: unknown = await response.json().catch(() => null);
    if (response.ok) return data as T;
    const failure = data as Partial<ApiFailure> | null;
    throw new ApiError(
      response.status,
      failure?.code ?? `HTTP_${response.status}`,
      failure?.message ?? 'Le serveur a refusé la demande.',
      failure?.field,
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, 'OFFLINE', 'Pas de connexion. Vérifiez le réseau, puis réessayez.');
  } finally {
    clearTimeout(timer);
  }
}
