import { StreetViewService } from './street-view.service';

describe('StreetViewService', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
    jest.restoreAllMocks();
  });

  it('queries Panoramax STAC search and sorts by distance/heading', async () => {
    process.env.OAM_STREET_VIEW_PROVIDER = 'panoramax';
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            id: 'far-pic',
            collection: 'col-1',
            geometry: { type: 'Point', coordinates: [-8.0028, 12.64] },
            properties: {
              datetime: '2026-10-01T10:00:00Z',
              'view:azimuth': 180,
              'pers:interior_orientation': 'equirectangular',
            },
            assets: {
              thumb: { href: 'https://panoramax.example/thumb1.jpg' },
              hd: { href: 'https://panoramax.example/hd1.jpg' },
            },
          },
          {
            id: 'near-pic',
            collection: 'col-1',
            geometry: { type: 'Point', coordinates: [-8.0028, 12.63925] },
            properties: {
              datetime: '2026-10-02T11:00:00Z',
              'view:azimuth': 90,
            },
            assets: {
              thumb: { href: 'https://panoramax.example/thumb2.jpg' },
              hd: { href: 'https://panoramax.example/hd2.jpg' },
            },
          },
        ],
      }),
    } as Response);

    const svc = new StreetViewService();
    const res = await svc.nearby({
      at: { latitude: 12.6392, longitude: -8.0028 },
      radiusMeters: 200,
      limit: 5,
      heading: 90,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res.providersUsed).toEqual(['panoramax']);
    expect(res.images.map((i) => i.id)).toEqual(['near-pic', 'far-pic']);
    expect(res.images[1].isEquirectangular).toBe(true);
  });

  it('merges Panoramax and Mapillary in auto mode when token is present', async () => {
    process.env.OAM_STREET_VIEW_PROVIDER = 'auto';
    process.env.OAM_MAPILLARY_TOKEN = 'mly_test_token';
    jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('panoramax')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            features: [
              {
                id: 'p1',
                geometry: { type: 'Point', coordinates: [-8.0029, 12.6393] },
                properties: { datetime: '2026-10-01T09:00:00Z' },
                assets: { thumb: { href: 'https://pano/1.jpg' } },
              },
            ],
          }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'm1',
              captured_at: 1760000000000,
              compass_angle: 45,
              is_pano: true,
              geometry: { type: 'Point', coordinates: [-8.00281, 12.63921] },
              thumb_256_url: 'https://mly/256.jpg',
              thumb_2048_url: 'https://mly/2048.jpg',
            },
          ],
        }),
      } as Response);
    });

    const svc = new StreetViewService();
    const res = await svc.nearby({
      at: { latitude: 12.6392, longitude: -8.0028 },
      radiusMeters: 150,
      limit: 10,
    });
    expect(res.providersUsed).toEqual(['panoramax', 'mapillary']);
    expect(res.images.map((i) => i.id)).toEqual(['m1', 'p1']);
    expect(res.images[0].provider).toBe('mapillary');
  });

  it('rejects requests when disabled with OAM_STREET_VIEW_PROVIDER=off', async () => {
    process.env.OAM_STREET_VIEW_PROVIDER = 'off';
    const svc = new StreetViewService();
    await expect(
      svc.nearby({
        at: { latitude: 12.6392, longitude: -8.0028 },
        radiusMeters: 100,
        limit: 10,
      }),
    ).rejects.toThrow(/disabled/i);
  });
});
