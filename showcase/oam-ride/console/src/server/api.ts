import 'server-only';
import type { ApiFailure } from '@contract';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { config } from './config';
import { ACCESS } from './session';

/** Un refus de l'API, avec la phrase qu'elle a écrite pour la personne. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT';

/** Appelle l'API sans session : pour la connexion. */
export async function call<T>(
  method: Method,
  path: string,
  { body, token }: { body?: unknown; token?: string } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${config().API_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(503, 'API_DOWN', 'Le serveur d’OAM-Ride ne répond pas. Réessayez dans un instant.');
  }
  if (response.status === 204) return undefined as T;
  const answer: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { code, message } = (answer ?? {}) as Partial<ApiFailure>;
    throw new ApiError(response.status, code ?? 'UNKNOWN', message ?? 'Le serveur a refusé cette demande.');
  }
  return answer as T;
}

/** Appelle l'API pour la personne connectée. Sans session valable, retour à la connexion. */
export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const token = (await cookies()).get(ACCESS)?.value;
  if (!token) redirect('/connexion');
  try {
    return await call<T>(method, path, { body, token });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect('/connexion?raison=expiree');
    throw error;
  }
}

/** Lit une page : ce qui n'existe pas donne la page 404. */
export async function read<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
  const search = new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) => (value === undefined || value === '' ? [] : [[name, String(value)]])),
  ).toString();
  try {
    return await api<T>('GET', search ? `${path}?${search}` : path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
