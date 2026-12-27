/** Appels du navigateur vers l'API du guide. */

export type Failure = 'offline' | 'map_service' | 'busy' | 'error';

export class ApiFailure extends Error {
  constructor(readonly kind: Failure) {
    super(kind);
    this.name = 'ApiFailure';
  }
}

export const FAILURE_TEXT: Record<Failure, string> = {
  offline: 'Vous êtes hors connexion.',
  map_service: 'Le service de cartes ne répond pas.',
  busy: 'Trop de demandes à la fois. Attendez une minute.',
  error: 'La demande n’a pas abouti.',
};

export async function getJson<T>(
  path: string,
  params: Record<string, string | undefined | null>,
  signal?: AbortSignal,
): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  let answer: Response;
  try {
    answer = await fetch(`${path}?${search}`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiFailure(navigator.onLine ? 'error' : 'offline');
  }
  if (answer.ok) return (await answer.json()) as T;
  throw new ApiFailure(answer.status === 503 ? 'map_service' : answer.status === 429 ? 'busy' : 'error');
}

export const at = (p: { latitude: number; longitude: number }) => `${p.latitude.toFixed(6)},${p.longitude.toFixed(6)}`;
