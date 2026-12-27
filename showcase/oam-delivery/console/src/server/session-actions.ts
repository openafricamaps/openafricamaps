'use server';

import type { Session } from '@contract';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, call } from './api';
import { config } from './config';
import { ACCESS, REFRESH, sessionCookies } from './session';

export interface FormState {
  error: string | null;
  field?: string;
  values: Record<string, string>;
}

async function open(session: Session): Promise<void> {
  const jar = await cookies();
  for (const cookie of sessionCookies(session, config().COOKIE_SECURE)) jar.set(cookie);
}

const text = (form: FormData, name: string) => String(form.get(name) ?? '');

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const values = { phone: text(form, 'phone') };
  try {
    const session = await call<Session>('POST', '/auth/login', {
      body: { ...values, password: text(form, 'password') },
    });
    if (session.user.role === 'client' || session.user.role === 'courier') {
      // Rien à faire ici : la session est refermée.
      await call('POST', '/auth/logout', { body: { refreshToken: session.refreshToken } }).catch(() => undefined);
      return { error: 'Ce compte s’ouvre dans l’application mobile, pas ici.', values };
    }
    await open(session);
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message, field: error.field, values };
    throw error;
  }
  redirect('/');
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const values = { name: text(form, 'name'), phone: text(form, 'phone') };
  try {
    await open(
      await call<Session>('POST', '/auth/register-merchant', {
        body: { ...values, password: text(form, 'password') },
      }),
    );
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message, field: error.field, values };
    throw error;
  }
  redirect('/commerce/etablissement');
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH)?.value;
  if (refreshToken) await call('POST', '/auth/logout', { body: { refreshToken } }).catch(() => undefined);
  jar.delete(ACCESS);
  jar.delete(REFRESH);
  redirect('/connexion');
}
