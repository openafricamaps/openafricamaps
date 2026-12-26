import { featureExternalId, type OsmiumFeature } from './features';
import { prepareFeature } from '../../geo-ops/engines/places/place-feature';

describe('osmium PBF feature parsing', () => {
  it('decodes node, way, relation and libosmium area IDs', () => {
    const mk = (id: string): OsmiumFeature => ({
      type: 'Feature',
      id,
      geometry: { type: 'Point', coordinates: [-8.0, 12.6] },
      properties: {},
    });

    expect(featureExternalId(mk('n472015329'))).toBe('node/472015329');
    expect(featureExternalId(mk('w674365063'))).toBe('way/674365063');
    expect(featureExternalId(mk('r12345'))).toBe('relation/12345');
    // Libosmium area IDs: even -> way (id / 2), odd -> relation ((id - 1) / 2)
    expect(featureExternalId(mk('a1348730126'))).toBe('way/674365063');
    expect(featureExternalId(mk('a24691'))).toBe('relation/12345');
    expect(featureExternalId(mk('a0'))).toBeNull();
    expect(featureExternalId(mk('x99'))).toBeNull();
  });

  it('extracts closed-way LineString and MultiPolygon campus POIs (e.g. CHU Point G, Bamako Airport)', () => {
    const known = new Set(['sante-clinique', 'services-administration']);

    const hospital = prepareFeature(
      {
        type: 'Feature',
        id: 'w674365063',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-7.9937, 12.67],
            [-7.9927, 12.67],
            [-7.9927, 12.671],
            [-7.9937, 12.67],
          ],
        },
        properties: {
          name: 'Centre Hospitalier Universitaire Point G',
          amenity: 'hospital',
        },
      },
      known,
    );
    expect(hospital).not.toBeNull();
    expect(hospital?.id).toBe('w674365063');
    expect(hospital?.osmKey).toBe('amenity=hospital');
    expect(hospital?.categorySlug).toBe('sante-clinique');

    const airport = prepareFeature(
      {
        type: 'Feature',
        id: 'a422371976',
        geometry: {
          type: 'MultiPolygon',
          coordinates: [
            [
              [
                [-7.95, 12.53],
                [-7.94, 12.53],
                [-7.94, 12.54],
                [-7.95, 12.53],
              ],
            ],
          ],
        },
        properties: {
          name: 'Aéroport International President Modibo Keïta - Senou',
          aeroway: 'aerodrome',
        },
      },
      known,
    );
    expect(airport).not.toBeNull();
    expect(airport?.id).toBe('w211185988');
    expect(airport?.osmKey).toBe('aeroway=aerodrome');
    expect(airport?.categorySlug).toBe('services-administration');
  });
});
