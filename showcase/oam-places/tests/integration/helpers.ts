import { randomUUID } from 'node:crypto';
import { db } from '@/db/client';
import { user } from '@/db/schema';
import type { PlaceFields } from '@/domain/contribution';
import type { Role } from '@/domain/roles';

export async function person(role: Role = 'member', name = role as string) {
  const id = randomUUID();
  await db().insert(user).values({ id, name, email: `${id}@exemple.test`, role });
  return { id, name };
}

export const NEW_PLACE: PlaceFields = {
  name: 'Couture Sira',
  category: 'mode-habillement',
  latitude: 12.6402,
  longitude: -8.0028,
  landmark: 'à deux portes de la mairie',
  phone: null,
  website: null,
  openingHours: 'Mo-Sa 08:00-18:00',
};
