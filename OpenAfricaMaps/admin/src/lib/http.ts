import { tr } from './i18n';
import { adminCode, setAdminCode } from './session';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const errorText = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : tr('Something went wrong.', 'Quelque chose a échoué.');

/** Calls the API that serves this page. */
export async function http<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await send(path, adminCode(), method, body);
  if (response.ok) return (await response.json().catch(() => null)) as T;
  // The code was changed in `.env`: ask for the new one.
  if (response.status === 401) setAdminCode('');
  throw new ApiError(await reason(response), response.status);
}

/** Keeps the code only once the service has accepted it. */
export async function signIn(code: string): Promise<void> {
  const response = await send('/v1/admin/geo/jobs/active', code);
  if (response.ok) return setAdminCode(code);
  if (response.status === 503) {
    const detail = await reason(response);
    throw new ApiError(
      tr(
        `The administration is closed on this service. ${detail}`,
        `L'administration est fermée sur ce service : OAM_ADMIN_TOKEN doit être rempli dans le fichier .env, avec au moins 32 caractères en production.`,
      ),
      503,
    );
  }
  throw new ApiError(await reason(response), response.status);
}

async function send(path: string, code: string, method = 'GET', body?: unknown): Promise<Response> {
  try {
    return await fetch(path, {
      method,
      cache: 'no-store',
      headers: {
        ...(code ? { Authorization: `Bearer ${code}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      tr('The service does not answer. Check that it is started.', "Le service ne répond pas. Vérifiez qu'il est démarré."),
      0,
    );
  }
}

async function reason(response: Response): Promise<string> {
  if (response.status === 401) {
    return tr('This administration code is not the right one.', "Ce code d'administration n'est pas le bon.");
  }
  if (response.status === 429) {
    return tr('Too many requests in a row. Wait a minute.', 'Trop de demandes à la suite. Attendez une minute.');
  }
  if (response.status === 502 || response.status === 504) {
    return tr('The service does not answer. Check that it is started.', "Le service ne répond pas. Vérifiez qu'il est démarré.");
  }
  const answer = (await response.json().catch(() => null)) as {
    message?: string | string[];
    error?: { message?: string } | string;
  } | null;
  const nested = typeof answer?.error === 'object' ? answer.error.message : undefined;
  const message = Array.isArray(answer?.message) ? answer.message.join(' ') : answer?.message;
  return (
    nested ??
    message ??
    tr(`The service refused the request (code ${response.status}).`, `Le service a refusé la demande (code ${response.status}).`)
  );
}
