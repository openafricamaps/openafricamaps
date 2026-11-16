import { osrmBaseUrlsFor } from './osrm.config';

describe('osrmBaseUrlsFor — profil du mode, puis voiture en secours', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('tricycle : son OSRM, puis la voiture', () => {
    process.env.OSRM_BASE_URL = 'http://car:5000';
    process.env.OSRM_TRICYCLE_URL = 'http://tricycle:5000';
    expect(osrmBaseUrlsFor('tricycle')).toEqual([
      'http://tricycle:5000',
      'http://car:5000',
    ]);
  });

  it('tricycle sans OSRM_TRICYCLE_URL : la voiture seule', () => {
    process.env.OSRM_BASE_URL = 'http://car:5000';
    delete process.env.OSRM_TRICYCLE_URL;
    expect(osrmBaseUrlsFor('tricycle')).toEqual(['http://car:5000']);
  });

  it('moto et voiture : inchangés', () => {
    process.env.OSRM_BASE_URL = 'http://car:5000';
    process.env.OSRM_MOTO_URL = 'http://moto:5000';
    process.env.OSRM_TRICYCLE_URL = 'http://tricycle:5000';
    expect(osrmBaseUrlsFor('motorcycle')).toEqual([
      'http://moto:5000',
      'http://car:5000',
    ]);
    expect(osrmBaseUrlsFor('driving')).toEqual(['http://car:5000']);
  });
});

describe('osrmBaseUrlsFor — camion', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('camion : son OSRM, puis la voiture ; sans variable, la voiture seule', () => {
    process.env.OSRM_BASE_URL = 'http://car:5000';
    process.env.OSRM_TRUCK_URL = 'http://truck:5000';
    expect(osrmBaseUrlsFor('truck')).toEqual([
      'http://truck:5000',
      'http://car:5000',
    ]);
    delete process.env.OSRM_TRUCK_URL;
    expect(osrmBaseUrlsFor('truck')).toEqual(['http://car:5000']);
  });
});
