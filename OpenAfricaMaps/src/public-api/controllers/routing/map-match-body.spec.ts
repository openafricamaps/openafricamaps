import { PublicErrorCode } from '../../public-api.errors';
import { parseMatchPath } from './map-match-body';

const at = (...timestamps: number[]) =>
  timestamps.map((timestamp) => ({
    latitude: 12.6392,
    longitude: -8.0028,
    timestamp,
  }));

const refusal = (timestamps: number[]) => {
  try {
    parseMatchPath(at(...timestamps));
  } catch (error) {
    return error as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

describe('parseMatchPath', () => {
  it('accepte des heures répétées ou avec des décimales', () => {
    const path = parseMatchPath(at(1757000000, 1757000000, 1757000000.5));
    expect(path.map(({ timestamp }) => timestamp)).toEqual([
      1757000000, 1757000000, 1757000000.5,
    ]);
  });

  it('refuse une heure que le moteur ne sait pas lire, au lieu d’annoncer une panne', () => {
    // Le moteur répondait 400 à ces demandes, et l'API « service indisponible ».
    const code = PublicErrorCode.INVALID_PARAMETER;
    expect(refusal([1757000010, 1757000000])).toMatchObject({ code });
    expect(refusal([1757000010, 1757000000]).message).toContain('point 1');
    expect(refusal([1757000000_000, 1757000005_000])).toMatchObject({ code });
    expect(refusal([1757000000_000, 1757000005_000]).message).toContain(
      'secondes',
    );
    expect(refusal([-5, 0])).toMatchObject({ code });
  });
});
