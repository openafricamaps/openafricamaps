'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Me, Outcome, Role } from '@/lib/types';
import { ApiError, api, call } from './api';
import { SESSION, sessionCookie } from './session';

/** Le serveur vérifie les droits et les valeurs. Ici, on rapporte sa réponse. */
async function attempt(run: () => Promise<unknown>): Promise<Outcome> {
  try {
    await run();
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message, fields: error.fields };
    throw error;
  }
}
const id = (value: string) => encodeURIComponent(value);

export async function askCode(phone: string): Promise<Outcome & { phone?: string; screenCode?: string }> {
  try {
    const sent = await call<{ phone: string; newcomer: boolean; screenCode?: string }>('POST', '/sign-in/code', { phone });
    if (sent.newcomer) return { ok: false, message: 'Ce numéro n’a pas de compte. L’équipe s’inscrit d’abord dans l’application.' };
    return { ok: true, phone: sent.phone, screenCode: sent.screenCode };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function signIn(phone: string, code: string): Promise<Outcome> {
  let signed: { token: string; me: Me };
  try {
    signed = await call('POST', '/sign-in', { phone, code });
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message };
    throw error;
  }
  if (signed.me.role === 'member') {
    await call('POST', '/sign-out', undefined, signed.token).catch(() => null);
    return { ok: false, message: 'Ce compte ne fait pas partie de l’équipe de relecture.' };
  }
  (await cookies()).set(sessionCookie(signed.token));
  redirect('/relecture');
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  if (token) await call('POST', '/sign-out', undefined, token).catch(() => null);
  jar.delete(SESSION);
  redirect('/connexion');
}

export const decide = async (listing: string, decision: 'publish' | 'reject' | 'suspend', note: string) =>
  attempt(() => api('POST', `/moderation/listings/${id(listing)}/decision`, { decision, note }));

export const closeReport = async (report: string, outcome: 'kept' | 'suspended', note: string) =>
  attempt(() => api('POST', `/moderation/reports/${id(report)}/close`, { outcome, note }));

export const suspendMember = async (member: string, suspended: boolean, note: string) =>
  attempt(() => api('POST', `/moderation/members/${id(member)}/suspend`, { suspended, note }));

export const setRole = async (member: string, role: Role) => attempt(() => api('POST', `/moderation/members/${id(member)}/role`, { role }));
