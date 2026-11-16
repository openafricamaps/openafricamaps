import { OsrmRoutingProvider } from './osrm.provider';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

/**
 * L'isochrone dérivée du service `/table`.
 *
 * Testée sans réseau. Ce qui compte est le CONTRAT :
 *   - un seul appel au moteur, quel que soit le nombre de contours ;
 *   - le budget de coordonnées reste sous le plafond des serveurs OSRM ;
 *   - la sortie est du GeoJSON VALIDE — anneau fermé, au moins quatre points ;
 *   - une zone inaccessible se dit explicitement, elle ne se devine pas.
 *
 * Aucun type OSRM n'est nommé ici : c'est délibéré, et c'est la propriété qui
 * permettra de brancher un moteur natif sans toucher au client.
 */

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const BAMAKO = { latitude: 12.6392, longitude: -8.0028 };

/** Réponse `/table` où chaque échantillon est atteignable en `seconds`. */
function tableWith(
  seconds: Array<number | null>,
  metersPerSample = 1000,
): unknown {
  return {
    code: 'Ok',
    durations: [seconds],
    distances: [seconds.map((s) => (s === null ? null : metersPerSample))],
  };
}

describe('OsrmRoutingProvider — isochrone', () => {
  const originalEnv = { ...process.env };
  let fetchMock: jest.Mock;
  let provider: OsrmRoutingProvider;

  beforeEach(() => {
    process.env.OSRM_BASE_URL = 'https://osrm.test';
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    provider = new OsrmRoutingProvider();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  function calledUrl(index = 0): URL {
    const calls = fetchMock.mock.calls as Array<[string]>;
    return new URL(calls[index][0]);
  }

  it('ne fait qu’UN appel au moteur, quel que soit le nombre de contours', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(tableWith(Array.from({ length: 96 }, () => 120))),
    );

    await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [5, 10, 15],
      mode: 'driving',
    });

    // Trois contours partagent le même calcul. Un appel par contour ferait
    // payer trois fois le même travail, et l'API rendrait le bon usage
    // (tout demander d'un coup) plus cher que le mauvais.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(calledUrl().pathname).toContain('/table/');
  });

  it('reste sous le plafond de 100 coordonnées des serveurs OSRM', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(tableWith(Array.from({ length: 96 }, () => 120))),
    );

    await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [30],
      mode: 'driving',
    });

    const url = calledUrl();
    const coordinates = url.pathname.split('/').pop()!.split(';');
    // Au-delà, le serveur refuse la requête — et l'endpoint entier tomberait.
    expect(coordinates.length).toBeLessThanOrEqual(100);
    // Le centre est la SOURCE, les échantillons les destinations.
    expect(url.searchParams.get('sources')).toBe('0');
    expect(url.searchParams.get('destinations')?.split(';')).toHaveLength(
      coordinates.length - 1,
    );
  });

  it('produit un GeoJSON Polygon valide — anneau fermé', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(tableWith(Array.from({ length: 96 }, () => 60))),
    );

    const result = await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [10],
      mode: 'driving',
    });

    const polygon = result.contours[0].polygon!;
    expect(polygon.type).toBe('Polygon');

    const ring = polygon.coordinates[0];
    // Un anneau GeoJSON doit être FERMÉ, sans quoi les moteurs de rendu le
    // rejettent ou le referment eux-mêmes, chacun à sa façon.
    expect(ring.length).toBeGreaterThanOrEqual(4);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    // Ordre GeoJSON : [longitude, latitude]. Bamako est à l'ouest et au nord
    // de l'équateur — inverser les deux placerait le contour en mer.
    for (const [lng, lat] of ring) {
      expect(lng).toBeLessThan(0);
      expect(lat).toBeGreaterThan(0);
    }
  });

  it('trie les contours par durée croissante, quel que soit l’ordre demandé', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(tableWith(Array.from({ length: 96 }, () => 60))),
    );

    const result = await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [15, 5, 10],
      mode: 'driving',
    });

    expect(result.contours.map((c) => c.minutes)).toEqual([5, 10, 15]);
  });

  it('emboîte les contours : un budget plus large couvre au moins autant', async () => {
    // Les anneaux proches sont rapides, les lointains lents : seul un gros
    // budget atteint les derniers.
    const seconds = Array.from({ length: 96 }, (_, i) => {
      const ring = (i % 6) + 1;
      return ring * 200;
    });
    fetchMock.mockResolvedValue(jsonResponse(tableWith(seconds)));

    const result = await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [5, 20],
      mode: 'driving',
    });

    const [small, large] = result.contours;
    expect(small.reachable).toBe(true);
    expect(large.reachable).toBe(true);

    // La surface d'un contour plus long ne peut pas être plus petite : les
    // afficher superposés sur une carte n'aurait sinon aucun sens.
    const spread = (polygon: NonNullable<typeof small.polygon>) => {
      const lats = polygon.coordinates[0].map(([, lat]) => lat);
      return Math.max(...lats) - Math.min(...lats);
    };
    expect(spread(large.polygon!)).toBeGreaterThanOrEqual(
      spread(small.polygon!),
    );
  });

  it('dit explicitement qu’une zone est inaccessible', async () => {
    // Aucun échantillon atteignable : un point posé hors du réseau routier.
    fetchMock.mockResolvedValue(
      jsonResponse(tableWith(Array.from({ length: 96 }, () => null))),
    );

    const result = await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [5],
      mode: 'driving',
    });

    // `reachable: false` plutôt qu'une erreur : la question était licite, la
    // réponse est « rien ». Et `polygon: null` plutôt qu'un polygone dégénéré,
    // qui ferait planter les moteurs de rendu.
    expect(result.contours[0]).toEqual({
      minutes: 5,
      reachable: false,
      polygon: null,
    });
  });

  it('applique la correction de vitesse ouest-africaine', async () => {
    // OSRM annonce 60 s pour 1 km ; à 28 km/h, la réalité est ~129 s. Un
    // contour de 1 minute ne doit donc RIEN contenir.
    fetchMock.mockResolvedValue(
      jsonResponse(
        tableWith(
          Array.from({ length: 96 }, () => 60),
          1000,
        ),
      ),
    );

    const result = await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [1],
      mode: 'driving',
    });

    // Sans la correction, l'isochrone couvrirait une zone qu'aucun véhicule ne
    // parcourt en une minute à Bamako — et contredirait l'ETA du même trajet,
    // calculé par la même API.
    expect(result.contours[0].reachable).toBe(false);
  });

  it('remonte l’indisponibilité du moteur plutôt qu’un contour vide', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 503));

    await expect(
      provider.isochrone({
        center: BAMAKO,
        contourMinutes: [5],
        mode: 'driving',
      }),
    ).rejects.toMatchObject({
      code: PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
    });
  });

  it('nomme le moteur, et rend le mode demandé', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(tableWith(Array.from({ length: 96 }, () => 60))),
    );

    const result = await provider.isochrone({
      center: BAMAKO,
      contourMinutes: [10],
      mode: 'motorcycle',
    });

    expect(result.engine).toBe('osrm');
    expect(result.mode).toBe('motorcycle');
    expect(result.center).toEqual(BAMAKO);
    // Moto, tricycle et camion ont leurs propres données OSRM ; le profil
    // de l'URL, lui, reste `driving` (OSRM ignore ce segment).
    expect(calledUrl().pathname).toContain('/driving/');
  });

  it('refuse le résultat quand le moteur signale une demande impossible', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: 'NoSegment' }));

    const error = await provider
      .isochrone({ center: BAMAKO, contourMinutes: [5], mode: 'driving' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PublicApiError);
    expect((error as PublicApiError).code).toBe(PublicErrorCode.NO_ROUTE_FOUND);
  });
});
