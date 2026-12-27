import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { Me, Summary } from '@/lib/types';
import { config } from './config';
import { SESSION } from './session';

/** Un refus du serveur, avec la phrase qu'il a écrite. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Sans session : pour se connecter. */
export async function call<T>(method: Method, path: string, body?: unknown, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${config().api}/v1${path}`, {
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
    throw new ApiError(503, 'OFFLINE', 'Le serveur d’OAM-Estate ne répond pas. Réessayez dans un moment.');
  }
  const text = await response.text();
  if (response.ok) return (text ? JSON.parse(text) : null) as T;
  let refusal: { code?: string; message?: string; fields?: Record<string, string> } = {};
  try {
    refusal = JSON.parse(text);
  } catch {
    // Un relais devant le serveur peut répondre en HTML.
  }
  throw new ApiError(response.status, refusal.code ?? 'FAILED', refusal.message ?? 'Une erreur est survenue.', refusal.fields);
}

/** Avec la session. Une session finie ramène à la connexion. */
export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) redirect('/connexion');
  try {
    return await call<T>(method, path, body, token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect('/connexion?raison=expiree');
    throw error;
  }
}

/** Une lecture dont l'absence est une page « introuvable ». */
export async function find<T>(path: string): Promise<T> {
  try {
    return await api<T>('GET', path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

/** La personne connectée. Quelqu'un hors de l'équipe n'a rien à faire ici. */
export const me = cache(async () => {
  const person = await api<Me>('GET', '/me');
  if (person.role === 'member') redirect('/connexion?raison=equipe');
  return person;
});

export const summary = cache(() => api<Summary>('GET', '/moderation/summary'));
