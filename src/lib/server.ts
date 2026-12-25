import { createStore } from './store';

const KEY = 'oam.admin';

/** The administration code: kept until the tab closes, never written on disk. */
export const adminCode = createStore<string>(readCode());

export function setAdminCode(code: string): void {
  adminCode.set(code);
  try {
    if (code) sessionStorage.setItem(KEY, code);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage refused: the code lives until the page is reloaded.
  }
}

function readCode(): string {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export class ServerError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Calls the internal routes of the service through the server of this application. */
export async function server(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
  const code = adminCode.get();
  let response: Response;
  try {
    response = await fetch(`/oam-server${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(code ? { Authorization: `Bearer ${code}` } : {}),
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
  } catch {
    throw new ServerError("Le serveur de l'application ne répond pas.", 0);
  }
  if (response.ok) return response;
  throw new ServerError(await reason(response), response.status);
}

async function reason(response: Response): Promise<string> {
  if (response.status === 401) return "Ce code d'administration n'est pas le bon.";
  if (response.status === 429) return 'Trop de demandes à la suite. Attendez une minute.';
  if (response.status === 502 || response.status === 504) return 'Le service ne répond pas. Vérifiez qu\'il est démarré.';
  const body = (await response.json().catch(() => null)) as { message?: string | string[]; error?: { message?: string } | string } | null;
  const nested = typeof body?.error === 'object' ? body.error.message : undefined;
  const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
  return nested ?? message ?? `Le service a refusé la demande (code ${response.status}).`;
}
