import type { Prisma } from '@prisma/client';

// ─── Catégories ─────────────────────────────────────────────────────────────

export interface PublicCategoryRef {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

export interface PublicCategory extends PublicCategoryRef {
  description: string | null;
  parentId: string | null;
}

/** Sélection Prisma correspondant exactement à `serializeCategory`. */
export const PUBLIC_CATEGORY_SELECT = {
  id: true,
  name: true,
  slug: true,
  icon: true,
  description: true,
  parentId: true,
} as const;

export type PublicCategoryRow = Prisma.CategoryGetPayload<{
  select: typeof PUBLIC_CATEGORY_SELECT;
}>;

export function serializeCategory(row: PublicCategoryRow): PublicCategory {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    icon: row.icon ?? null,
    description: row.description ?? null,
    parentId: row.parentId ?? null,
  };
}
