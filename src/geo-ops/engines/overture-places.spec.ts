import { mapOvertureCategory } from './overture-category-map';
import { prepareOvertureFeature } from './overture-places.engine';

describe('Overture Maps Places mapping and preparation', () => {
  const known = new Set([
    'pharmacie',
    'restaurant-alimentation',
    'banque-transfert',
    'supermarche',
  ]);

  it('maps Overture taxonomy categories to OpenAfricaMaps slugs', () => {
    expect(mapOvertureCategory('pharmacy')).toBe('pharmacie');
    expect(mapOvertureCategory('unknown', ['coffee_shop'])).toBe(
      'restaurant-alimentation',
    );
    expect(mapOvertureCategory('commercial_bank')).toBe('banque-transfert');
    expect(mapOvertureCategory('unmapped_spaceport')).toBeNull();
  });

  it('prepares valid Overture GeoJSON point features with ov: prefix', () => {
    const prepared = prepareOvertureFeature(
      {
        type: 'Feature',
        id: '08f1234567',
        geometry: { type: 'Point', coordinates: [-8.0028, 12.6392] },
        properties: {
          names: { primary: 'Pharmacie du Fleuve' },
          categories: { primary: 'pharmacy', alternate: ['retail'] },
          addresses: [{ freeform: 'Rue 14', locality: 'Bamako' }],
          phones: ['+223 20 22 00 00'],
          websites: ['https://example.org'],
        } as unknown as Record<string, unknown>,
      },
      known,
    );

    expect(prepared).toMatchObject({
      id: 'ov:08f1234567',
      name: 'Pharmacie du Fleuve',
      categorySlug: 'pharmacie',
      latitude: 12.6392,
      longitude: -8.0028,
      address: 'Rue 14, Bamako',
      phone: '+223 20 22 00 00',
      website: 'https://example.org',
    });
  });

  it('rejects features without id, name, Point geometry or mapped category', () => {
    expect(
      prepareOvertureFeature(
        {
          type: 'Feature',
          id: '1',
          geometry: { type: 'LineString', coordinates: [] },
          properties: { name: 'X' },
        },
        known,
      ),
    ).toBeNull();
  });
});
