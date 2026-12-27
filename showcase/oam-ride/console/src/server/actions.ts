'use server';

import type { AdminDriver, Fare, FareRule, Ride } from '@contract';
import { refresh } from 'next/cache';
import { api, ApiError } from './api';

export type Outcome<T = null> = { ok: true; value: T } | { ok: false; message: string };

/** L'API vérifie les droits et les valeurs. Ici, on rapporte sa réponse. */
async function attempt<T>(run: () => Promise<T>, reload = true): Promise<Outcome<T>> {
  try {
    const value = await run();
    if (reload) refresh();
    return { ok: true, value };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message };
    throw error;
  }
}

const id = (value: string) => encodeURIComponent(value);

export async function reviewDriver(
  driver: string,
  review: 'approved' | 'rejected' | 'suspended',
  note: string | null,
): Promise<Outcome> {
  return attempt(async () => {
    await api<AdminDriver>('PUT', `/admin/drivers/${id(driver)}/review`, { review, note });
    return null;
  });
}

export async function suspendUser(user: string, suspended: boolean): Promise<Outcome> {
  return attempt(async () => {
    await api('PUT', `/admin/users/${id(user)}/suspension`, { suspended });
    return null;
  });
}

export async function cancelRide(ride: string, reason: string): Promise<Outcome> {
  return attempt(async () => {
    await api<Ride>('POST', `/admin/rides/${id(ride)}/cancel`, { reason });
    return null;
  });
}

export async function saveFare(rule: FareRule): Promise<Outcome> {
  return attempt(async () => {
    await api('PUT', '/admin/fares', rule);
    return null;
  });
}

export async function tryFare(
  fare: FareRule,
  trip: { distanceMeters: number; durationSeconds: number; night: boolean },
): Promise<Outcome<Fare>> {
  return attempt(() => api<Fare>('POST', '/admin/fares/preview', { fare, ...trip }), false);
}
