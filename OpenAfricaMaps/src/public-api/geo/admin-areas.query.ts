import type { PrismaService } from '../../prisma/prisma.service';
import { PublicApiError } from '../public-api.errors';
import {
  serializeArea,
  PUBLIC_AREA_SELECT,
  type PublicArea,
} from '../serializers/geography.serializer';
import { breadcrumb } from './area-breadcrumb.query';

export interface AreaListParams {
  countryCode: string;
  level?: number;
  parentId?: string;
  query?: string;
  limit: number;
}

export async function listAreas(
  prisma: PrismaService,
  params: AreaListParams,
): Promise<PublicArea[]> {
  const country = await prisma.country.findFirst({
    where: {
      code: { equals: params.countryCode, mode: 'insensitive' },
      status: 'READY',
    },
    select: { id: true },
  });
  if (!country) {
    throw PublicApiError.notFound(`Pays « ${params.countryCode} » inconnu.`);
  }

  const rows = await prisma.adminArea.findMany({
    where: {
      countryId: country.id,
      isActive: true,
      ...(params.level ? { level: params.level } : {}),
      ...(params.parentId ? { parentId: params.parentId } : {}),
      ...(params.query
        ? { name: { contains: params.query, mode: 'insensitive' } }
        : {}),
    },
    select: PUBLIC_AREA_SELECT,
    orderBy: [{ level: 'asc' }, { name: 'asc' }],
    take: params.limit,
  });

  return rows.map(serializeArea);
}

export async function findArea(
  prisma: PrismaService,
  idOrSlug: string,
): Promise<PublicArea & { breadcrumb: PublicArea[] }> {
  const area = await prisma.adminArea.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      country: { status: 'READY' },
    },
    select: PUBLIC_AREA_SELECT,
  });
  if (!area) {
    throw PublicApiError.notFound(
      `Aucune aire ne correspond à « ${idOrSlug} ».`,
    );
  }

  return {
    ...serializeArea(area),
    breadcrumb: await breadcrumb(prisma, area.id),
  };
}
