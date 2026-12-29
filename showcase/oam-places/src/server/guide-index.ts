import 'server-only';
import { asc, desc, inArray, max, sql } from 'drizzle-orm';
import { cache } from 'react';
import { db } from '@/db/client';
import { guideIndex } from '@/db/schema';
import { CATEGORY_SLUGS, SECTIONS } from '@/domain/categories';
import type { Position } from '@/domain/place';
import { city } from '@/lib/env';
import { directory } from '@/sources/directory';

/**
 * L'index du guide : le nombre de lieux par quartier et par catégorie, comme
 * les pages de fin d'un guide imprimé. Il est calculé en lisant tous les lieux
 * de la ville, puis gardé dans la base : la page d'accueil n'attend pas
 * OpenAfricaMaps, et reste juste pendant une panne.
 */

const MAX_AGE_MS = 24 * 3600_000;

interface Tally {
  localityId: string;
  localityName: string;
  category: string;
  count: number;
  latitude: number;
  longitude: number;
}

export async function rebuildGuideIndex(): Promise<{ places: number; localities: number }> {
  const { center, radiusMeters } = city();
  const tallies = new Map<string, Tally>();
  let places = 0;

  // Une catégorie après l'autre, pour ne pas charger le serveur.
  for (const category of CATEGORY_SLUGS) {
    let cursor: string | undefined;
    do {
      const page = await directory.list(
        { near: center, radiusMeters, categories: [category], limit: 100 },
        cursor,
      );
      if (page.sources.oam !== 'ok') throw new Error('OpenAfricaMaps ne répond pas : index inchangé');
      for (const { locality, position } of page.places) {
        if (!locality) continue;
        places += 1;
        const key = `${locality.id}:${category}`;
        const tally = tallies.get(key) ?? {
          localityId: locality.id,
          localityName: locality.name,
          category,
          count: 0,
          latitude: 0,
          longitude: 0,
        };
        tally.count += 1;
        tally.latitude += position.latitude;
        tally.longitude += position.longitude;
        tallies.set(key, tally);
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  }

  const updatedAt = new Date();
  const rows = [...tallies.values()].map((t) => ({
    localityId: t.localityId,
    localityName: t.localityName,
    category: t.category,
    count: t.count,
    center: { latitude: t.latitude / t.count, longitude: t.longitude / t.count },
    updatedAt,
  }));
  await db().transaction(async (tx) => {
    await tx.delete(guideIndex);
    if (rows.length > 0) await tx.insert(guideIndex).values(rows);
  });
  return { places, localities: new Set(rows.map((r) => r.localityId)).size };
}

let rebuilding: Promise<unknown> | undefined;

/** Recalcule l'index s'il a plus d'un jour. À lancer après la réponse. */
export async function refreshGuideIndexIfOld(): Promise<void> {
  if (rebuilding) return;
  const [row] = await db().select({ at: max(guideIndex.updatedAt) }).from(guideIndex);
  if (row?.at && Date.now() - row.at.getTime() < MAX_AGE_MS) return;
  rebuilding = rebuildGuideIndex()
    .catch((error: unknown) => console.warn('Index du guide non recalculé :', (error as Error).message))
    .finally(() => {
      rebuilding = undefined;
    });
  await rebuilding;
}

export interface SectionCount {
  slug: string;
  name: string;
  count: number;
}

export async function sectionCounts(): Promise<{ sections: SectionCount[]; total: number; updatedAt: Date | null }> {
  const rows = await db()
    .select({
      category: guideIndex.category,
      total: sql<number>`sum(${guideIndex.count})::int`,
      at: max(guideIndex.updatedAt),
    })
    .from(guideIndex)
    .groupBy(guideIndex.category);
  const byCategory = new Map(rows.map((r) => [r.category, r.total]));
  return {
    sections: SECTIONS.map((s) => ({
      slug: s.slug,
      name: s.name,
      count: s.categories.reduce((sum, c) => sum + (byCategory.get(c) ?? 0), 0),
    })),
    total: rows.reduce((sum, r) => sum + r.total, 0),
    updatedAt: rows[0]?.at ?? null,
  };
}

export interface LocalityEntry {
  id: string;
  name: string;
  count: number;
  center: Position;
}

export const localities = cache(async (): Promise<LocalityEntry[]> => {
  const total = sql<number>`sum(${guideIndex.count})::int`;
  const rows = await db()
    .select({
      id: guideIndex.localityId,
      name: sql<string>`min(${guideIndex.localityName})`,
      count: total,
      latitude: sql<number>`sum(ST_Y(${guideIndex.center}) * ${guideIndex.count}) / sum(${guideIndex.count})`,
      longitude: sql<number>`sum(ST_X(${guideIndex.center}) * ${guideIndex.count}) / sum(${guideIndex.count})`,
    })
    .from(guideIndex)
    .groupBy(guideIndex.localityId)
    .orderBy(asc(sql`min(${guideIndex.localityName})`));
  return rows.map(({ latitude, longitude, ...row }) => ({ ...row, center: { latitude, longitude } }));
});

export interface LocalityMix extends LocalityEntry {
  /** Ses rubriques, de la plus fournie à la moins fournie. */
  mix: { category: string; count: number }[];
}

/** Les quartiers où le guide connaît le plus de lieux, et ce qu'on y trouve. */
export async function largestLocalities(limit: number): Promise<LocalityMix[]> {
  const largest = [...(await localities())].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
  if (largest.length === 0) return [];
  const rows = await db()
    .select({ id: guideIndex.localityId, category: guideIndex.category, count: guideIndex.count })
    .from(guideIndex)
    .where(inArray(guideIndex.localityId, largest.map((entry) => entry.id)))
    .orderBy(desc(guideIndex.count), asc(guideIndex.category));
  return largest.map((entry) => ({
    ...entry,
    mix: rows.filter((row) => row.id === entry.id).map(({ category, count }) => ({ category, count })),
  }));
}

/** Un quartier de l'index, d'après son identifiant. */
export async function findLocality(id: string): Promise<LocalityEntry | null> {
  return (await localities()).find((entry) => entry.id === id) ?? null;
}
