import type { GeoJobLauncherService } from '../geo-ops/countries/geo-job-launcher.service';
import type { SettingsService } from '../settings/settings.service';
import { SettingsController } from './settings.controller';

describe('choosing a basemap provider', () => {
  const saved = { ...process.env };
  const startMissingBasemap = jest.fn();
  const controller = new SettingsController(
    { change: () => Promise.resolve({}) } as unknown as SettingsService,
    {
      startMissingBasemap,
      tilesBuildActive: () => Promise.resolve(false),
    } as unknown as GeoJobLauncherService,
  );
  beforeEach(() => {
    process.env.OAM_DATA_DIR = '/nowhere';
    startMissingBasemap.mockClear();
  });
  afterAll(() => {
    process.env = { ...saved };
  });

  it('starts the build of a map that does not exist yet', async () => {
    await controller.change({ settings: { OAM_BASEMAP_PROVIDER: 'oam' } });
    expect(startMissingBasemap).toHaveBeenCalledTimes(1);
  });

  it('builds nothing for another setting', async () => {
    await controller.change({ settings: { OAM_UPDATE_SCHEDULE: 'daily' } });
    expect(startMissingBasemap).not.toHaveBeenCalled();
  });
});
