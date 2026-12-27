import 'server-only';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { place } from '@/db/schema';

/** Derniers lieux ajoutés ou corrigés par les habitants. */
export async function recentPlaces(limit: number) {
  const rows = await db()
    .select()
    .from(place)
    .where(eq(place.status, 'published'))
    .orderBy(desc(place.updatedAt))
    .limit(limit);
  return rows.map((row) => ({
    id: row.oamId ?? row.id,
    name: row.name,
    category: row.category,
    localityName: row.localityName,
    corrected: row.oamId !== null,
    isDemo: row.isDemo,
    updatedAt: row.updatedAt,
  }));
}
