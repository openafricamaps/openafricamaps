import { z } from 'zod';
import { CATEGORY_SLUGS } from './categories';
import { parseHours } from './opening-hours';

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au plus`)
    .transform((value) => value.replace(/\s+/g, ' ') || null)
    .nullable();

const phone = text(30).refine((value) => value === null || /^\+?[\d\s().-]{6,}$/.test(value), {
  message: 'Écrivez un numéro, par exemple +223 20 22 98 12',
});

const website = text(200)
  .transform((value) => (value && !/^[a-z]+:/i.test(value) ? `https://${value}` : value))
  .refine((value) => value === null || z.url({ protocol: /^https?$/ }).safeParse(value).success, {
    message: 'Écrivez une adresse, par exemple https://exemple.ml',
  });

const openingHours = text(200).refine((value) => value === null || parseHours(value) !== null, {
  message: 'Horaires illisibles',
});

/** Ce qu'une personne peut écrire ou corriger. */
export const placeFieldsSchema = z.object({
  name: z.string().trim().min(2, 'Donnez le nom du lieu').max(120, '120 caractères au plus'),
  category: z.enum(CATEGORY_SLUGS, { error: 'Choisissez une catégorie' }),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  landmark: text(160).default(null),
  phone: phone.default(null),
  website: website.default(null),
  openingHours: openingHours.default(null),
});

export type PlaceFields = z.infer<typeof placeFieldsSchema>;
export type PlaceFieldName = keyof PlaceFields;

export const REPORT_REASONS = {
  closed: 'Le lieu n’existe plus',
  wrong_position: 'Il est mal placé sur la carte',
  duplicate: 'Il figure deux fois dans le guide',
  not_a_place: 'Ce n’est pas ce genre de lieu',
  other: 'Autre chose',
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

const message = text(600).default(null);

export const newPlaceSchema = z.object({
  fields: placeFieldsSchema,
  message,
  /** La personne a vu les lieux proches et confirme que le sien est différent. */
  confirmedNotDuplicate: z.boolean().default(false),
});

export const editSchema = z.object({
  placeId: z.string().min(1).max(120),
  /**
   * Seulement ce qui change. Le reste garde sa valeur d'OpenStreetMap, même
   * écrite dans une forme que le guide n'accepterait pas d'une personne.
   */
  fields: z
    .object({ ...placeFieldsSchema.shape, landmark: text(160), phone, website, openingHours })
    .partial(),
  message,
});

export const reportSchema = z
  .object({
    placeId: z.string().min(1).max(120),
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], {
      error: 'Choisissez un motif',
    }),
    message,
  })
  .refine((value) => value.reason !== 'other' || value.message !== null, {
    path: ['message'],
    message: 'Dites ce qui ne va pas',
  });

export const FIELD_NAMES: Record<PlaceFieldName, string> = {
  name: 'Nom',
  category: 'Catégorie',
  latitude: 'Position',
  longitude: 'Position',
  landmark: 'Repère',
  phone: 'Téléphone',
  website: 'Site web',
  openingHours: 'Horaires',
};

/** Un déplacement plus court ne se voit pas sur le terrain. */
const SAME_SPOT_DEGREES = 0.00002;

/** Champs que la proposition change. La position compte pour un seul champ. */
export function changedFields(before: PlaceFields, after: PlaceFields): PlaceFieldName[] {
  const names = (Object.keys(FIELD_NAMES) as PlaceFieldName[]).filter(
    (name) => name !== 'latitude' && name !== 'longitude' && before[name] !== after[name],
  );
  const moved =
    Math.abs(before.latitude - after.latitude) > SAME_SPOT_DEGREES ||
    Math.abs(before.longitude - after.longitude) > SAME_SPOT_DEGREES;
  return moved ? [...names, 'latitude'] : names;
}

export const KIND_NAMES = {
  new_place: 'Nouveau lieu',
  edit: 'Correction',
  report: 'Signalement',
} as const;

export const STATUS_NAMES = {
  pending: 'En attente',
  accepted: 'Acceptée',
  rejected: 'Refusée',
  withdrawn: 'Retirée',
} as const;

export type ContributionKind = keyof typeof KIND_NAMES;
export type ContributionStatus = keyof typeof STATUS_NAMES;
