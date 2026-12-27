import { describe, expect, it } from 'vitest';
import type { Place } from '@/domain/place';
import { createDirectory, type DirectoryQuery } from '@/sources/directory';
import { fakeSource, makePlace } from '../fake-source';

const query: DirectoryQuery = { near: { latitude: 12.63, longitude: -8 }, limit: 100 };

const series = (prefix: string, count: number, step: number, change: Partial<Place> = {}) =>
  Array.from({ length: count }, (_, i) => makePlace({ id: `${prefix}${i}`, distanceMeters: i * step, ...change }));

async function readAll(directory: ReturnType<typeof createDirectory>, q: DirectoryQuery) {
  const places: Place[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const answer = await directory.list(q, cursor);
    places.push(...answer.places);
    if (!answer.nextCursor) return places;
    cursor = answer.nextCursor;
  }
  throw new Error('La lecture ne finit pas');
}

describe('réunir les sources', () => {
  it('rend tout, une seule fois, du plus proche au plus loin', async () => {
    const oam = fakeSource('oam', series('n', 95, 10), { pageSize: 20 });
    const local = fakeSource('local', series('oap-', 13, 47, { source: 'local' }), { pageSize: 5 });
    const places = await readAll(createDirectory([local.source, oam.source]), query);
    expect(places).toHaveLength(108);
    expect(new Set(places.map((p) => p.id)).size).toBe(108);
    const distances = places.map((p) => p.distanceMeters!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it('garde l’ordre entre les catégories d’une rubrique', async () => {
    const places = [...series('a', 30, 30, { category: 'supermarche' }), ...series('b', 30, 7, { category: 'boutique-kiosque' })];
    const oam = fakeSource('oam', places, { pageSize: 8 });
    const read = await readAll(createDirectory([oam.source]), { ...query, categories: ['supermarche', 'boutique-kiosque'] });
    expect(read).toHaveLength(60);
    expect(read.every((p, i) => i === 0 || read[i - 1]!.distanceMeters! <= p.distanceMeters!)).toBe(true);
  });

  it('ne perd pas les lieux posés au même endroit, à la limite d’une page', async () => {
    const oam = fakeSource('oam', series('n', 30, 0), { pageSize: 7 });
    expect(await readAll(createDirectory([oam.source]), query)).toHaveLength(30);
  });

  it('montre la version corrigée à la place de l’originale', async () => {
    const oam = fakeSource('oam', [makePlace({ id: 'n1', distanceMeters: 5 }), makePlace({ id: 'n2', distanceMeters: 9 })]);
    const local = fakeSource('local', [makePlace({ id: 'n1', distanceMeters: 5, corrected: true, name: 'Corrigé' })], { replaces: ['n1'] });
    const directory = createDirectory([local.source, oam.source]);
    const { places } = await directory.list(query);
    expect(places.map((p) => p.name)).toEqual(['Corrigé', 'n2']);
    expect(await directory.get('n1')).toMatchObject({ name: 'Corrigé' });
  });

  it('dit qu’un lieu a été retiré, au lieu de rendre l’original', async () => {
    const oam = fakeSource('oam', [makePlace({ id: 'n1' })]);
    const local = fakeSource('local', [], { replaces: ['n1'] });
    const directory = createDirectory([local.source, oam.source]);
    expect(await directory.get('n1')).toBe('hidden');
    expect(await directory.get('n9')).toBeNull();
  });

  it('continue sans la source en panne, et le signale', async () => {
    const oam = fakeSource('oam', series('n', 5, 10));
    oam.state.down = true;
    const local = fakeSource('local', series('oap-', 2, 10, { source: 'local' }));
    const page = await createDirectory([local.source, oam.source]).list(query);
    expect(page.places).toHaveLength(2);
    expect(page.sources).toEqual({ local: 'ok', oam: 'unavailable' });
    expect(page.nextCursor).toBeNull();
  });

  it('cherche plus loin quand peu de lieux sont ouverts', async () => {
    const places = series('n', 60, 10).map((p, i) => ({ ...p, isOpenNow: i % 10 === 0 }));
    const oam = fakeSource('oam', places, { pageSize: 10 });
    const page = await createDirectory([oam.source]).list({ ...query, openNow: true });
    expect(page.places).toHaveLength(6);
    expect(oam.state.calls).toBe(6);
  });

  it('refuse un curseur qui n’est pas le sien', async () => {
    const directory = createDirectory([fakeSource('oam', []).source]);
    await expect(directory.list(query, 'n-importe-quoi')).rejects.toThrow();
  });
});
