import { featureToPoi } from './poi-feature';

const point = { type: 'Point', coordinates: [-7.99, 12.64] };

describe('featureToPoi', () => {
  it('range une pharmacie sous sa catégorie, avec sa provenance OSM', () => {
    const poi = featureToPoi({
      id: 'n1',
      geometry: point,
      properties: { amenity: 'pharmacy', name: 'Pharmacie du Marché' },
    });
    expect(poi).toMatchObject({
      id: 'n1',
      name: 'Pharmacie du Marché',
      category: 'pharmacy',
      osmKey: 'amenity=pharmacy',
    });
  });

  it('ignore ce qui n’a pas de nom : on ne cherche pas un lieu anonyme', () => {
    expect(
      featureToPoi({
        id: 'n2',
        geometry: point,
        properties: { amenity: 'school' },
      }),
    ).toBeNull();
  });

  it('ignore le mobilier et les détails', () => {
    expect(
      featureToPoi({
        id: 'n3',
        geometry: point,
        properties: { amenity: 'bench', name: 'Banc public' },
      }),
    ).toBeNull();
  });

  it('prend la clé la plus parlante : un hôtel est du tourisme, pas un bureau', () => {
    const poi = featureToPoi({
      id: 'n4',
      geometry: point,
      properties: {
        office: 'company',
        tourism: 'hotel',
        name: 'Hôtel de l’Amitié',
      },
    });
    expect(poi?.osmKey).toBe('tourism=hotel');
  });

  it('ne garde que les tags utiles et compose une adresse', () => {
    const poi = featureToPoi({
      id: 'w5',
      geometry: { type: 'Polygon', coordinates: [] },
      properties: {
        shop: 'supermarket',
        name: 'Marché Rose',
        alt_name: 'Supermarché Rose',
        'addr:housenumber': '12',
        'addr:street': 'Rue 14',
        'addr:suburb': 'Hamdallaye',
        'building:levels': '3',
        source: 'survey',
      },
    });
    expect(poi?.address).toBe('12 Rue 14, Hamdallaye');
    expect(poi?.tags).toEqual({
      alt_name: 'Supermarché Rose',
      'addr:housenumber': '12',
      'addr:street': 'Rue 14',
      'addr:suburb': 'Hamdallaye',
    });
  });

  it('range un aéroport et une gare, pas un quai de bus', () => {
    expect(
      featureToPoi({
        id: 'a1',
        geometry: point,
        properties: { aeroway: 'aerodrome', name: 'Aéroport de Bamako-Sénou' },
      })?.osmKey,
    ).toBe('aeroway=aerodrome');
    expect(
      featureToPoi({
        id: 'n9',
        geometry: point,
        properties: { railway: 'station', name: 'Gare de Bamako' },
      })?.category,
    ).toBe('station');
    expect(
      featureToPoi({
        id: 'n8',
        geometry: point,
        properties: { public_transport: 'platform', name: 'Arrêt Marché' },
      }),
    ).toBeNull();
  });

  it('refuse une feature sans géométrie ni identifiant', () => {
    expect(
      featureToPoi({
        id: 'n6',
        geometry: null,
        properties: { amenity: 'bank', name: 'BDM' },
      }),
    ).toBeNull();
    expect(
      featureToPoi({
        geometry: point,
        properties: { amenity: 'bank', name: 'BDM' },
      }),
    ).toBeNull();
  });
});
