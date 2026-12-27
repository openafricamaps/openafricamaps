'use server';

import type { Session } from '@contract';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, call } from '@/server/api';
import { config } from '@/server/config';
import { ACCESS, REFRESH, sessionCookies } from '@/server/session';

export interface LoginState {
  error: string | null;
  phone: string;
}

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const phone = String(form.get('phone') ?? '');
  try {
    const session = await call<Session>('POST', '/auth/login', {
      body: { phone, password: String(form.get('password') ?? '') },
    });
    if (session.user.role !== 'admin') {
      // Un client ou un chauffeur n'a rien à faire ici : sa session est refermée.
      await call('POST', '/auth/logout', { body: { refreshToken: session.refreshToken } }).catch(() => undefined);
      return { error: 'Ce compte n’est pas celui du central. Utilisez l’application OAM-Ride.', phone };
    }
    const jar = await cookies();
    for (const cookie of sessionCookies(session, config().COOKIE_SECURE)) jar.set(cookie);
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message, phone };
    throw error;
  }
  redirect('/');
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH)?.value;
  if (refreshToken) await call('POST', '/auth/logout', { body: { refreshToken } }).catch(() => undefined);
  jar.delete(ACCESS);
  jar.delete(REFRESH);
  redirect('/connexion');
}
