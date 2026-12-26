import { placeListCacheKey } from './place-list-cache-key';

describe('placeListCacheKey', () => {
  const base = { limit: 20, query: 'pharmacie', countryCode: 'ML' };

  it('partage le résultat de deux requêtes équivalentes', () => {
    expect(
      placeListCacheKey({ ...base, query: 'Pharmacie', countryCode: 'ml' }),
    ).toBe(placeListCacheKey(base));
    const near = { latitude: 12.639201, longitude: -8.002801 };
    expect(placeListCacheKey({ ...base, near })).toBe(
      placeListCacheKey({
        ...base,
        near: { latitude: 12.639203, longitude: -8.002803 },
      }),
    );
  });

  it.each([
    ['page', { cursor: 'abc' }],
    ['limite', { limit: 50 }],
    ['pays', { countryCode: 'SN' }],
    ['catégorie', { categorySlug: 'pharmacie' }],
    ['origine', { source: 'custom' as const }],
    ['zone', { areaId: 'pharmacie' }],
    ['ouverture', { openNow: true }],
    ['emprise', { bbox: { west: -8, south: 12, east: -7, north: 13 } }],
    ['position', { near: { latitude: 12.6, longitude: -8 } }],
  ])('distingue un autre filtre : %s', (_, over) => {
    expect(placeListCacheKey({ ...base, ...over })).not.toBe(
      placeListCacheKey(base),
    );
  });

  it('est effacée avec les autres caches de lieux', () => {
    expect(placeListCacheKey(base)).toMatch(/^oam:public:places:/);
  });
});
