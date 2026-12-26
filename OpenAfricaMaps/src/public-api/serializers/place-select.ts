import type { Prisma } from '@prisma/client';

/** Prisma selection matching `serializePlace` exactly. */
export const PUBLIC_PLACE_SELECT = {
  id: true,
  name: true,
  latitude: true,
  longitude: true,
  address: true,
  phone: true,
  website: true,
  openingHours: true,
  tags: true,
  syncedAt: true,
  category: { select: { id: true, name: true, slug: true, icon: true } },
  country: { select: { code: true, name: true, timezone: true } },
  adminArea: { select: { id: true, name: true, level: true, localType: true } },
  locality: { select: { id: true, name: true, kind: true } },
} as const;

/** Shape of a row selected by `PUBLIC_PLACE_SELECT`, derived from the schema. */
export type PublicPlaceRow = Prisma.PlaceGetPayload<{
  select: typeof PUBLIC_PLACE_SELECT;
}>;
