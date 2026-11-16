import { buildWithFallback } from './tiles.pipeline';

describe('buildWithFallback', () => {
  it('runs the oam build directly when provider is oam', async () => {
    const protomaps = jest.fn().mockResolvedValue(undefined);
    const oam = jest.fn().mockResolvedValue(undefined);
    const onFallback = jest.fn().mockResolvedValue(undefined);

    await buildWithFallback({
      provider: 'oam',
      servedVersion: null,
      protomaps,
      oam,
      onFallback,
    });

    expect(oam).toHaveBeenCalledTimes(1);
    expect(protomaps).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('runs Protomaps without touching oam when Protomaps succeeds', async () => {
    const protomaps = jest.fn().mockResolvedValue(undefined);
    const oam = jest.fn().mockResolvedValue(undefined);
    const onFallback = jest.fn().mockResolvedValue(undefined);

    await buildWithFallback({
      provider: 'protomaps',
      servedVersion: '20261115T090000Z',
      protomaps,
      oam,
      onFallback,
    });

    expect(protomaps).toHaveBeenCalledTimes(1);
    expect(oam).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('keeps the basemap in service when a Protomaps update fails', async () => {
    const protomaps = jest
      .fn()
      .mockRejectedValue(new Error('builds.json unreachable'));
    const oam = jest.fn().mockResolvedValue(undefined);
    const onFallback = jest.fn().mockResolvedValue(undefined);

    await expect(
      buildWithFallback({
        provider: 'protomaps',
        servedVersion: '20261115T090000Z',
        protomaps,
        oam,
        onFallback,
      }),
    ).rejects.toThrow(
      /basemap 20261115T090000Z stays in service.*builds\.json unreachable/,
    );

    expect(oam).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('falls back to building the oam basemap when Protomaps fails with no basemap yet', async () => {
    const protomaps = jest
      .fn()
      .mockRejectedValue(new Error('schema 5.0.0 unsupported'));
    const oam = jest.fn().mockResolvedValue(undefined);
    const onFallback = jest.fn().mockResolvedValue(undefined);

    await buildWithFallback({
      provider: 'protomaps',
      servedVersion: null,
      protomaps,
      oam,
      onFallback,
    });

    expect(onFallback).toHaveBeenCalledWith('schema 5.0.0 unsupported');
    expect(oam).toHaveBeenCalledTimes(1);
  });
});
