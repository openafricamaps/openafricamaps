'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { changeRole, dropCorrection, setPlaceStatus, setSuspended } from '@/server/admin';
import { accept, reject } from '@/server/contributions';
import { requirePermission } from '@/server/session';
import { attempt, type ActionResult } from './result';

const note = z
  .string()
  .trim()
  .max(600)
  .transform((value) => value || null)
  .nullable()
  .optional();

export async function acceptContribution(input: unknown): Promise<ActionResult<{ placeId: string | null }>> {
  return attempt(async () => {
    const person = await requirePermission('moderate');
    const { id, ...options } = z
      .object({ id: z.uuid(), note, takeDown: z.boolean().optional() })
      .parse(input);
    const result = await accept(id, person, options);
    revalidatePath('/admin', 'layout');
    return result;
  });
}

export async function rejectContribution(input: unknown): Promise<ActionResult> {
  return attempt(async () => {
    const person = await requirePermission('moderate');
    const { id, note: reason } = z.object({ id: z.uuid(), note: z.string().max(600) }).parse(input);
    await reject(id, person, reason);
    revalidatePath('/admin', 'layout');
    return undefined;
  });
}

const placeId = z.string().min(1).max(120);

export async function changePlaceStatus(input: unknown): Promise<ActionResult> {
  return attempt(async () => {
    const person = await requirePermission('managePlaces');
    const { id, status } = z
      .object({ id: placeId, status: z.enum(['published', 'hidden']) })
      .parse(input);
    await setPlaceStatus(id, status, person);
    revalidatePath('/admin', 'layout');
    return undefined;
  });
}

export async function forgetCorrection(id: unknown): Promise<ActionResult> {
  return attempt(async () => {
    const person = await requirePermission('managePlaces');
    await dropCorrection(placeId.parse(id), person);
    revalidatePath('/admin', 'layout');
    return undefined;
  });
}

export async function changeUserRole(input: unknown): Promise<ActionResult> {
  return attempt(async () => {
    const person = await requirePermission('manageUsers');
    const { id, role } = z
      .object({ id: z.string().min(1), role: z.enum(['member', 'moderator', 'admin']) })
      .parse(input);
    await changeRole(id, role, person);
    revalidatePath('/admin', 'layout');
    return undefined;
  });
}

export async function changeUserSuspension(input: unknown): Promise<ActionResult> {
  return attempt(async () => {
    const person = await requirePermission('manageUsers');
    const { id, suspended } = z.object({ id: z.string().min(1), suspended: z.boolean() }).parse(input);
    await setSuspended(id, suspended, person);
    revalidatePath('/admin', 'layout');
    return undefined;
  });
}
