import type { PrismaService } from '../../prisma/prisma.service';
import {
  serializeArea,
  type PublicArea,
} from '../serializers/geography.serializer';

/**
 * Fil d'Ariane : tous les ancêtres, soi-même compris.
 *
 * `path @> chemin` est un unique opérateur indexé (GiST sur ltree) — là où
 * une CTE récursive coûterait une remontée par niveau et ne s'indexerait pas.
 */
export async function breadcrumb(
  prisma: PrismaService,
  areaId: string,
): Promise<PublicArea[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      slug: string;
      level: number;
      localType: string | null;
      parentId: string | null;
      code: string;
    }>
  >`
    SELECT a.id, a.name, a.slug, a.level, a."localType", a."parentId", c.code
    FROM admin_area a
    JOIN countries c ON c.id = a."countryId"
    WHERE a.path @> (SELECT path FROM admin_area WHERE id = ${areaId})
    ORDER BY a.level ASC
  `;
  return rows.map((r) => serializeArea({ ...r, country: { code: r.code } }));
}
