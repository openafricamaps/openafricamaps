import { GeoSearchService } from './geo-search.service';
import type { GeocodingService } from './geocoding.service';
import type { PublicGeoService } from '../public-geo.service';
import type { PublicPlacesService } from '../public-places.service';
import type { GeocodingResult } from './geocoding.types';

/**
 * La composition des deux sources — c'est ici que se joue la promesse de
 * cohérence : nos quartiers ne doivent JAMAIS être déclassés par une réponse
 * OpenStreetMap.
 */

const BADALABOUGOU = {
  type: 'locality',
  id: 'loc-1',
  name: 'Badalabougou',
  countryCode: 'ml',
  location: { latitude: 12.62, longitude: -8.0 },
  confidence: 0.92,
};

const AVENUE: GeocodingResult = {
  providerId: 'way/123',
  displayName: 'Avenue Modibo Keïta, Bamako Coura, Bamako, Mali',
  latitude: 12.6392,
  longitude: -8.0028,
  type: 'residential',
  category: 'highway',
  address: { road: 'Avenue Modibo Keïta', city: 'Bamako', countryCode: 'ml' },
};

function build(overrides: {
  own?: unknown[];
  addresses?: GeocodingResult[];
  places?: unknown[];
}) {
  const forwardGeocode = jest.fn().mockResolvedValue(overrides.own ?? []);
  const searchOrEmpty = jest.fn().mockResolvedValue(overrides.addresses ?? []);
  const reverseGeocode = jest.fn().mockRejectedValue(new Error('not covered'));
  const list = jest
    .fn()
    .mockResolvedValue({ places: overrides.places ?? [], nextCursor: null });

  const service = new GeoSearchService(
    { forwardGeocode, reverseGeocode } as unknown as PublicGeoService,
    { list } as unknown as PublicPlacesService,
    { searchOrEmpty } as unknown as GeocodingService,
  );

  return { service, forwardGeocode, reverseGeocode, searchOrEmpty, list };
}

describe('geocode — composition des deux sources', () => {
  it('place les résultats OpenAfricaMaps devant les adresses externes', async () => {
    const { service } = build({ own: [BADALABOUGOU], addresses: [AVENUE] });

    const results = await service.geocode({ query: 'bada', limit: 5 });

    expect(results[0].source).toBe('local');
    expect(results[0].name).toBe('Badalabougou');
    expect(results[1].source).toBe('osm');
  });

  it('ne consulte pas le moteur externe quand notre index suffit', async () => {
    const { service, searchOrEmpty } = build({
      own: [BADALABOUGOU, { ...BADALABOUGOU, id: 'loc-2' }],
    });

    await service.geocode({ query: 'bada', limit: 2 });

    // La limite est atteinte : appeler le moteur coûterait un créneau de
    // cadence pour un résultat que personne ne verra.
    expect(searchOrEmpty).not.toHaveBeenCalled();
  });

  it('ne demande au moteur que le complément manquant', async () => {
    const { service, searchOrEmpty } = build({ own: [BADALABOUGOU] });

    await service.geocode({ query: 'bada', limit: 5 });

    expect(searchOrEmpty).toHaveBeenCalledWith(
      'bada',
      expect.objectContaining({ limit: 4 }),
    );
  });

  it('sépare le nom du lieu de sa situation', async () => {
    const { service } = build({ addresses: [AVENUE] });

    const [result] = await service.geocode({ query: 'modibo', limit: 5 });

    expect(result.name).toBe('Avenue Modibo Keïta');
    expect(result.displayName).toBe(AVENUE.displayName);
    expect(result.location).toEqual({ latitude: 12.6392, longitude: -8.0028 });
    expect(result.countryCode).toBe('ml');
    // Pas de score inventé : le moteur n'en fournit aucun de comparable.
    expect(result.confidence).toBeNull();
  });

  it('respecte la limite globale', async () => {
    const { service } = build({
      own: [BADALABOUGOU],
      addresses: [AVENUE, AVENUE, AVENUE],
    });

    const results = await service.geocode({ query: 'ba', limit: 2 });
    expect(results).toHaveLength(2);
  });

  it('restreint au pays demandé, et l’ouvre sur demande', async () => {
    const { service, searchOrEmpty } = build({ addresses: [] });

    await service.geocode({ query: 'dakar', limit: 5, countryCode: 'sn' });
    expect(searchOrEmpty).toHaveBeenLastCalledWith(
      'dakar',
      expect.objectContaining({ countryCodes: ['sn'] }),
    );

    await service.geocode({ query: 'dakar', limit: 5, worldwide: true });
    expect(searchOrEmpty).toHaveBeenLastCalledWith(
      'dakar',
      expect.objectContaining({ countryCodes: null }),
    );
  });

  it('prioritizes matching POIs ahead of generic localities for category queries', async () => {
    const airport: GeocodingResult = {
      providerId: 'place:w211185988',
      displayName:
        'Aéroport International President Modibo Keïta - Senou, Bamako',
      latitude: 12.5399,
      longitude: -7.9466,
      type: 'aerodrome',
      category: 'aeroway',
      address: { city: 'Bamako', countryCode: 'ml' },
    };
    const { service, searchOrEmpty, forwardGeocode } = build({
      own: [{ ...BADALABOUGOU, name: 'Bamako' }],
      addresses: [airport],
    });

    const results = await service.geocode({
      query: 'aeroport bamako senou',
      limit: 5,
    });

    expect(searchOrEmpty).toHaveBeenCalledWith(
      'aeroport bamako senou',
      expect.objectContaining({ limit: 5 }),
    );
    expect(forwardGeocode).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 4 }),
    );
    expect(results[0].type).toBe('aerodrome');
    expect(results[0].name).toContain('Modibo Keïta');
  });
});

describe('position de l’appelant', () => {
  const bias = { latitude: 12.6392, longitude: -8.0028 };

  it.each(['Hamdallaye', 'pharmacie'])(
    'est transmise à l’index territorial (%s)',
    async (query) => {
      const { service, forwardGeocode } = build({});

      await service.geocode({ query, limit: 5, bias });

      expect(forwardGeocode).toHaveBeenCalledWith(
        expect.objectContaining({ bias }),
      );
    },
  );
});

describe('autocomplete', () => {
  it('ne consulte aucune source en deçà de trois caractères', async () => {
    const { service, forwardGeocode, searchOrEmpty } = build({});

    await expect(
      service.autocomplete({ query: 'ba', limit: 5 }),
    ).resolves.toEqual([]);

    expect(forwardGeocode).not.toHaveBeenCalled();
    expect(searchOrEmpty).not.toHaveBeenCalled();
  });

  it('cherche dès le troisième caractère et ajoute matchedSubstrings', async () => {
    const { service, forwardGeocode } = build({ own: [BADALABOUGOU] });

    const suggestions = await service.autocomplete({ query: 'bad', limit: 5 });
    expect(forwardGeocode).toHaveBeenCalled();
    expect(suggestions[0].matchedSubstrings).toEqual([
      { offset: 0, length: 3 },
    ]);
  });

  it('decodes full and biased short Plus Codes directly', async () => {
    const { service, forwardGeocode } = build({});

    const [fullMatch] = await service.geocode({
      query: '7C4HJXQ9+22',
      limit: 5,
    });
    expect(fullMatch.type).toBe('plus_code');
    expect(fullMatch.confidence).toBe(1);
    expect(fullMatch.location).not.toBeNull();
    expect(forwardGeocode).not.toHaveBeenCalled();

    const [shortMatch] = await service.geocode({
      query: 'JXQ9+22',
      bias: { latitude: 12.6392, longitude: -8.0028 },
      limit: 5,
    });
    expect(shortMatch.type).toBe('plus_code');
    expect(shortMatch.name).toBe('7C4HJXQ9+22');
  });
});

describe('search — lieux et adresses', () => {
  it('renvoie les deux jeux séparés', async () => {
    const place = { id: 'p1', name: 'Pharmacie du Point G' };
    const { service } = build({ places: [place], addresses: [AVENUE] });

    const result = await service.search({ query: 'pharmacie', limit: 10 });

    expect(result.places).toEqual([place]);
    expect(result.addresses).toHaveLength(1);
    expect(result.addresses[0].source).toBe('osm');
  });

  it('sert quand même les lieux si le moteur d’adresses est en panne', async () => {
    const place = { id: 'p1', name: 'Pharmacie du Point G' };
    const { service, searchOrEmpty } = build({ places: [place] });
    // `searchOrEmpty` absorbe la panne en amont : le contrat vérifié ici est
    // qu'une réponse vide du moteur ne vide pas la réponse entière.
    searchOrEmpty.mockResolvedValue([]);

    const result = await service.search({ query: 'pharmacie', limit: 10 });

    expect(result.places).toHaveLength(1);
    expect(result.addresses).toHaveLength(0);
  });
});
