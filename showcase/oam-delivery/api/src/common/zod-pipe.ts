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
const badId = { error: 'Identifiant incorrect.' };
export const Id = (name = 'id') => Param(name, new ZodPipe(z.uuid(badId)));

export const words = (label: string, max: number, min = 1) =>
  z
    .string({ error: `${label} : à remplir.` })
    .trim()
    .min(min, `${label} : à remplir.`)
    .max(max, `${label} : ${max} caractères au plus.`);

/** Un texte qu'on peut laisser vide. */
export const maybe = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères au plus.`)
    .nullish()
    .transform((text) => text || null);

export const fields = {
  id: z.uuid(badId),
  name: words('Le nom', 80, 2),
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
  latitude: z.coerce.number({ error: 'Position incorrecte.' }).min(-90).max(90),
  longitude: z.coerce.number({ error: 'Position incorrecte.' }).min(-180).max(180),
};

/** Une page de liste, qui repart d'une date. */
export const page = z.object({
  cursor: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

/** Un point choisi par la personne, le nom qu'elle a vu, et sa consigne. */
export const spot = z.object({
  latitude: fields.latitude,
  longitude: fields.longitude,
  name: maybe('Le nom du lieu', 120),
  note: maybe('La consigne', 200),
});
export type Spot = z.infer<typeof spot>;
