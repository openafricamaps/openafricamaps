import { describe, expect, it } from 'vitest';
import { rankByApproach, type Candidate } from '../../src/domain/choose-drivers.js';

const candidate = (driverId: string, meters: number, idleSince = 0): Candidate => ({
  driverId,
  meters,
  idleSince,
});

describe('rankByApproach', () => {
  it('préfère le temps de trajet à la distance : le fleuve sépare', () => {
    const ranked = rankByApproach([candidate('en face', 600), candidate('même rive', 1_400)], {
      durations: [[900], [240]],
      distances: [[7_000], [1_900]],
    });
    expect(ranked.map((one) => one.driverId)).toEqual(['même rive', 'en face']);
    expect(ranked[0]).toMatchObject({ seconds: 240, meters: 1_900 });
  });

  it('à une minute près, donne la course à celui qui attend depuis le plus longtemps', () => {
    const ranked = rankByApproach([candidate('récent', 500, 2_000), candidate('ancien', 520, 1_000)], {
      durations: [[125], [170]],
      distances: [[800], [820]],
    });
    expect(ranked[0]?.driverId).toBe('ancien');
  });

  it('écarte ceux qu’aucune route ne relie et ceux qui sont trop loin', () => {
    const ranked = rankByApproach([candidate('île', 300), candidate('loin', 9_000), candidate('ici', 900)], {
      durations: [[null], [2_000], [180]],
      distances: [[null], [15_000], [1_200]],
    });
    expect(ranked.map((one) => one.driverId)).toEqual(['ici']);
  });

  it('se rabat sur la distance quand OpenAfricaMaps est en panne', () => {
    const ranked = rankByApproach([candidate('b', 2_000), candidate('a', 500)], null);
    expect(ranked).toEqual([
      { driverId: 'a', seconds: 100, meters: 500 },
      { driverId: 'b', seconds: 400, meters: 2_000 },
    ]);
  });
});
