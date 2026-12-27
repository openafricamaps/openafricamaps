import { Body, Param, Query, type PipeTransform } from '@nestjs/common';
import { z, type ZodType } from 'zod';
import { normalizePhone } from '../domain/phone.js';
import { ApiError } from './api-error.js';

class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const read = this.schema.safeParse(value ?? {});
    if (read.success) return read.data;
    const [issue] = read.error.issues;
    throw new ApiError(
      400,
      'INVALID_INPUT',
      issue?.message ?? 'Valeur refusée.',
      issue?.path.join('.') || undefined,
    );
  }
}

/** Le corps, validé. Un champ inconnu est ignoré, jamais transmis. */
export const Input = <T>(schema: ZodType<T>) => Body(new ZodPipe(schema));
export const Filter = <T>(schema: ZodType<T>) => Query(new ZodPipe(schema));
export const Id = (name = 'id') =>
  Param(name, new ZodPipe(z.uuid({ error: 'Identifiant incorrect.' })));

const words = (max: number, label: string) =>
  z
    .string({ error: `${label} manque.` })
    .trim()
    .max(max, `${label} : ${max} caractères au plus.`);

export const fields = {
  name: words(80, 'Le nom').min(2, 'Écrivez votre nom complet.'),
  phone: z.string({ error: 'Le numéro manque.' }).transform((raw, context) => {
    const phone = normalizePhone(raw);
    if (phone) return phone;
    context.addIssue({ code: 'custom', message: 'Ce numéro n’est pas complet.' });
    return z.NEVER;
  }),
  password: z
    .string({ error: 'Le mot de passe manque.' })
    .min(8, 'Le mot de passe a 8 caractères au moins.')
    .max(128, 'Le mot de passe est trop long.'),
  note: words(200, 'La note').transform((text) => text || null),
  reason: words(200, 'La raison'),
  latitude: z.coerce.number({ error: 'Position incorrecte.' }).min(-90).max(90),
  longitude: z.coerce.number({ error: 'Position incorrecte.' }).min(-180).max(180),
  cursor: z.iso.datetime({ offset: true }).optional(),
};

/** Un point choisi par la personne, et le nom qu'elle a vu dans la recherche. */
export const spot = z.object({
  latitude: fields.latitude,
  longitude: fields.longitude,
  name: words(120, 'Le nom du lieu').nullish(),
});
export type Spot = z.infer<typeof spot>;
