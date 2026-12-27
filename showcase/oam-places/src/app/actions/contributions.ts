'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { editSchema, newPlaceSchema, reportSchema } from '@/domain/contribution';
import { proposeEdit, proposePlace, report, withdraw, type Submission } from '@/server/contributions';
import { requirePermission } from '@/server/session';
import { attempt, type ActionResult } from './result';

export async function sendNewPlace(input: unknown): Promise<ActionResult<Submission>> {
  return attempt(async () => {
    const person = await requirePermission('contribute');
    const result = await proposePlace(person.id, newPlaceSchema.parse(input));
    revalidatePath('/mes-contributions');
    return result;
  });
}

export async function sendEdit(input: unknown): Promise<ActionResult<Submission>> {
  return attempt(async () => {
    const person = await requirePermission('contribute');
    const result = await proposeEdit(person.id, editSchema.parse(input));
    revalidatePath('/mes-contributions');
    return result;
  });
}

export async function sendReport(input: unknown): Promise<ActionResult<Submission>> {
  return attempt(async () => {
    const person = await requirePermission('contribute');
    const result = await report(person.id, reportSchema.parse(input));
    revalidatePath('/mes-contributions');
    return result;
  });
}

export async function withdrawContribution(id: unknown): Promise<ActionResult> {
  return attempt(async () => {
    const person = await requirePermission('contribute');
    await withdraw(person.id, z.uuid().parse(id));
    revalidatePath('/mes-contributions');
    return undefined;
  });
}
