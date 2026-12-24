import type { PublicGeoService } from '../../public-geo.service';
import { BuildingsController } from './buildings.controller';

describe('GET /v1/buildings', () => {
  const buildingAt = jest.fn();
  const buildingsInBox = jest.fn();
  const controller = new BuildingsController({
    buildingAt,
    buildingsInBox,
  } as unknown as PublicGeoService);
  beforeEach(() => {
    buildingAt.mockReset().mockResolvedValue(null);
    buildingsInBox
      .mockReset()
      .mockResolvedValue({ buildings: [], nextCursor: null });
  });

  it.each([
    ['nothing', {}],
    ['both', { at: '12.6,-8', bbox: '-8,12.6,-7.99,12.61' }],
    ['a box that is too large', { bbox: '-8.1,12.5,-7.9,12.7' }],
  ])('refuses %s', async (_, query) => {
    await expect(
      controller.list(query as Record<string, string>),
    ).rejects.toThrow();
    expect(buildingsInBox).not.toHaveBeenCalled();
  });

  it('accepts a box of exactly the maximum size, and caps the page', async () => {
    await controller.list({ bbox: '-8.05,12.6,-8,12.65', limit: '9999' });
    expect(buildingsInBox).toHaveBeenCalledWith(expect.anything(), {
      limit: 500,
      cursor: undefined,
    });
  });

  it('credits the source of the footprints it returns', async () => {
    buildingAt.mockResolvedValue({ id: 'gob:x', source: 'GOOGLE' });
    const { data, attribution } = await controller.list({ at: '12.6,-8' });
    expect(data).toHaveLength(1);
    expect(attribution.map((a) => a.source)).toContain('Google Open Buildings');
  });

  it('answers an empty list where nothing was imported', async () => {
    expect((await controller.list({ at: '12.6,-8' })).data).toEqual([]);
  });
});
