import type { BasemapReader } from '../maps/basemap.reader';
import type { MapsService } from '../maps/maps.service';
import { AdminBasemapController } from './admin-basemap.controller';

const publicStyle = {
  glyphs: 'http://localhost/static/fonts/{fontstack}/{range}.pbf',
  sprite: 'http://localhost/static/sprites/light',
  sources: {
    basemap: { type: 'vector', tiles: ['http://localhost/v1/maps/tiles'] },
    oam: { type: 'vector', tiles: ['http://localhost/v1/maps/tiles/admin'] },
  },
  layers: [
    { id: 'background' },
    { id: 'roads', source: 'basemap' },
    { id: 'borders', source: 'oam' },
  ],
};

function controller(built: boolean) {
  const style = jest.fn().mockResolvedValue(publicStyle);
  return {
    style,
    admin: new AdminBasemapController(
      {
        basemap: () =>
          Promise.resolve(
            built ? { version: 'v1', meta: { provider: 'oam' } } : null,
          ),
      } as unknown as BasemapReader,
      { style } as unknown as MapsService,
    ),
  };
}

describe('AdminBasemapController', () => {
  it('sends the pages to its own addresses, which only need the admin code', async () => {
    const answer = await controller(true).admin.style('light');
    expect(JSON.stringify(answer)).not.toContain('http://');
    expect(answer.sources).toEqual({
      basemap: {
        type: 'vector',
        tiles: ['/v1/admin/geo/map/basemap/{z}/{x}/{y}?v=v1'],
      },
    });
    expect(answer.layers).toHaveLength(2);
  });

  it('leaves an empty background when no basemap is built', async () => {
    const answer = await controller(false).admin.style('light');
    expect(answer.sources).toEqual({});
    expect(answer.layers).toEqual([{ id: 'background' }]);
  });

  it('writes the names in French unless English is asked for', async () => {
    const { admin, style } = controller(true);
    await admin.style('dark', 'en');
    await admin.style('dark', 'xx');
    expect(style.mock.calls.map(([, , options]) => options as unknown)).toEqual(
      [{ lang: 'en' }, { lang: 'fr' }],
    );
  });
});
