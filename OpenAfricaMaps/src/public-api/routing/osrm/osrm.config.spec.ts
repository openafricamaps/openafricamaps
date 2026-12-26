import { KNOWN_PROFILES } from '../../../geo-ops/routing/osrm-datasets';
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

describe('osrmBaseUrlsFor — walking and cycling isolation', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('never falls back to car OSRM for walking or cycling', () => {
    process.env.OSRM_BASE_URL = 'http://car:5000';
    delete process.env.OSRM_FOOT_URL;
    delete process.env.OSRM_BIKE_URL;
    expect(osrmBaseUrlsFor('walking')).toEqual([]);
    expect(osrmBaseUrlsFor('cycling')).toEqual([]);

    process.env.OSRM_FOOT_URL = 'http://foot:5000';
    process.env.OSRM_BIKE_URL = 'http://bike:5000';
    expect(osrmBaseUrlsFor('walking')).toEqual(['http://foot:5000']);
    expect(osrmBaseUrlsFor('cycling')).toEqual(['http://bike:5000']);
  });
});

describe('osrmBaseUrlsFor — OAM_PROFILES says which engines are in use', () => {
  const saved = { ...process.env };

  // Every address is given in advance, as docker-compose.yml does.
  beforeEach(() => {
    process.env.OSRM_BASE_URL = 'http://car:5000';
    process.env.OSRM_MOTO_URL = 'http://moto:5000';
    process.env.OSRM_TRICYCLE_URL = 'http://tricycle:5000';
    process.env.OSRM_TRUCK_URL = 'http://truck:5000';
    process.env.OSRM_FOOT_URL = 'http://foot:5000';
    process.env.OSRM_BIKE_URL = 'http://bike:5000';
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it('never calls an engine that is not in use', () => {
    process.env.OAM_PROFILES = 'car,moto';
    expect(osrmBaseUrlsFor('truck')).toEqual(['http://car:5000']);
    expect(osrmBaseUrlsFor('tricycle')).toEqual(['http://car:5000']);
    expect(osrmBaseUrlsFor('walking')).toEqual([]);
    expect(osrmBaseUrlsFor('cycling')).toEqual([]);
    expect(osrmBaseUrlsFor('motorcycle')).toEqual([
      'http://moto:5000',
      'http://car:5000',
    ]);
  });

  it('accepts every name known to the routing build', () => {
    process.env.OAM_PROFILES = ` ${KNOWN_PROFILES.join(' , ').toUpperCase()} `;
    expect(osrmBaseUrlsFor('truck')[0]).toBe('http://truck:5000');
    expect(osrmBaseUrlsFor('tricycle')[0]).toBe('http://tricycle:5000');
    expect(osrmBaseUrlsFor('motorcycle')[0]).toBe('http://moto:5000');
    expect(osrmBaseUrlsFor('walking')).toEqual(['http://foot:5000']);
    expect(osrmBaseUrlsFor('cycling')).toEqual(['http://bike:5000']);
  });

  it('uses every address given when OAM_PROFILES is not set', () => {
    process.env.OAM_PROFILES = '';
    expect(osrmBaseUrlsFor('truck')[0]).toBe('http://truck:5000');
  });
});
