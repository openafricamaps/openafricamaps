/** @jest-environment jsdom */
import { createOamAttributionControl, OamClient } from '../../sdks/sdk/src';
import { OamMap, type OamMapOptions } from '../../sdks/sdk/src/map';
import * as engine from '../../test/support/fake-engine';

jest.mock('../../sdks/sdk/src/map/engine', () =>
  jest.requireActual<typeof import('../../test/support/fake-engine')>(
    '../../test/support/fake-engine',
  ),
);

const CENTER = [12.6392, -8.0028] as const;
const client = new OamClient({
  baseUrl: 'https://maps.example.org/v1',
  apiKey: 'public-key',
});

const open = (options: Partial<OamMapOptions> = {}) =>
  new OamMap('#map', { client, center: CENTER, ...options });

/** A map whose first style has loaded. */
function openReady(options?: Partial<OamMapOptions>) {
  const map = open(options);
  const inside = engine.Map.last;
  inside.loadStyle();
  return { map, inside };
}

const ids = (inside: engine.Map, source: string) =>
  inside.sources[source].features.map(({ properties }) => properties.id);

const credits = () =>
  document.querySelector<HTMLButtonElement>('.oam-attribution-ctrl > button');

beforeAll(() => {
  // Missing from jsdom.
  URL.createObjectURL = jest.fn(() => 'blob:worker');
});

beforeEach(() => {
  document.documentElement.lang = 'fr';
  document.body.innerHTML = '<div id="map" class="mine"><p>Loading</p></div>';
  engine.Map.failure = null;
});

describe('container', () => {
  it('takes a selector or an element', () => {
    open({ zoom: 11 });
    expect(engine.Map.last.options).toMatchObject({
      center: [-8.0028, 12.6392],
      zoom: 11,
      attributionControl: false,
    });
    document.body.innerHTML = '<div></div>';
    new OamMap(document.querySelector('div')!, { client, center: CENTER });
    expect(engine.Map.last.options.zoom).toBe(13);
    expect(document.querySelector('div > div > canvas')).not.toBeNull();
  });

  it('says what is wrong with it', () => {
    const at = (target: unknown) => () =>
      new OamMap(target as string, { client, center: CENTER });
    expect(at('#missing')).toThrow('no element matches "#missing"');
    expect(at('map')).toThrow('For an id, write "#map"');
    expect(at(null)).toThrow('the container is not an element');
    open();
    expect(at('#map')).toThrow('already has a map');
  });

  it('is left as it was when the engine cannot start', () => {
    const before = document.body.innerHTML;
    engine.Map.failure = new Error('WebGL2 is not available');
    expect(open).toThrow('WebGL2 is not available');
    expect(document.body.innerHTML).toBe(before);
  });

  it('refuses a position that is not one', () => {
    expect(() => open({ center: [126, -8] })).toThrow('Invalid position');
    expect(() => open({ center: 'Bamako' })).toThrow('latitude first');
    const { map } = openReady();
    expect(() => map.setPosition('12.6,')).toThrow('Invalid position');
  });
});

describe('content', () => {
  it('draws what was given before the style came, longitude first', () => {
    const map = open();
    map.setMarkers([{ id: 'a', point: { latitude: 12.6, longitude: -8 } }]);
    map.setLines([
      { id: 'route', points: [CENTER, '12.65,-7.98'] },
      { id: 'too-short', points: [CENTER] },
    ]);
    map.setPosition(CENTER);
    const inside = engine.Map.last;
    expect(inside.sources).toEqual({});
    inside.loadStyle();

    expect(inside.sources['oam-sdk-markers'].features).toEqual([
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-8, 12.6] },
        properties: { id: 'a', color: '#C4502A', radius: 8, label: '' },
      },
    ]);
    expect(ids(inside, 'oam-sdk-lines')).toEqual(['route']);
    expect(ids(inside, 'oam-sdk-position')).toEqual(['position']);
    // The same layers, in the same order, as in React Native and Flutter.
    expect(inside.layers.map(({ id }) => id)).toEqual([
      'oam-sdk-zones',
      'oam-sdk-zones-outline',
      'oam-sdk-lines-outline',
      'oam-sdk-lines',
      'oam-sdk-markers',
      'oam-sdk-markers-icon',
      'oam-sdk-markers-picture',
      'oam-sdk-markers-label',
      'oam-sdk-position-halo',
      'oam-sdk-position',
    ]);
  });

  it('draws an icon once it is loaded, and again on another style', async () => {
    Object.assign(globalThis, {
      createImageBitmap: jest.fn().mockResolvedValue({ width: 54 }),
    });
    const { map, inside } = openReady();
    const drawn = () => inside.sources['oam-sdk-markers'].features[0];
    const marker = { id: 'a', point: CENTER, icon: 'shop' as const };
    map.setMarkers([marker]);
    // Its room is kept: the dot does not grow when the icon comes.
    expect(drawn().properties).not.toHaveProperty('icon');
    expect(drawn().properties.radius).toBe(14);
    await new Promise((resolve) => setTimeout(resolve));
    const image = 'oam-sdk-icon-shop';
    expect(drawn().properties).toMatchObject({ icon: image, scale: 0.7 });
    expect(inside.images[image]).toEqual({ pixelRatio: 2, sdf: true });

    map.setMarkers([{ ...marker, radius: 20 }]);
    expect(drawn().properties).toMatchObject({ icon: image, scale: 1 });
    expect(createImageBitmap).toHaveBeenCalledTimes(1);
    map.setTheme('dark');
    inside.loadStyle();
    expect(inside.images).toHaveProperty([image]);
  });

  it('keeps the dot when a picture does not load, or an icon does not exist', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation();
    warn.mockClear();
    HTMLImageElement.prototype.decode = jest
      .fn()
      .mockRejectedValue(new Error());
    const { map, inside } = openReady();
    const failed = jest.fn();
    map.on('error', failed);
    const markers = [
      { id: 'a', point: CENTER, icon: { url: '/lost.png' } },
      { id: 'b', point: CENTER, icon: 'toString' as 'shop' },
    ];
    map.setMarkers(markers);
    map.setMarkers(markers);
    await new Promise((resolve) => setTimeout(resolve));
    for (const { properties } of inside.sources['oam-sdk-markers'].features) {
      expect(properties).toEqual({
        id: properties.id,
        color: '#C4502A',
        radius: 8,
        label: '',
      });
    }
    expect(failed).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledWith(
      new Error('OamMap: the marker image /lost.png did not load.'),
    );
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('replaces the previous content at each call', () => {
    const { map, inside } = openReady({ positionColor: '#123456' });
    map.setMarkers([
      { id: 'a', point: CENTER },
      { id: 'b', point: CENTER },
    ]);
    map.setMarkers([{ id: 'c', point: CENTER, color: '#000000', radius: 4 }]);
    expect(ids(inside, 'oam-sdk-markers')).toEqual(['c']);
    map.setLines([{ id: 'l', points: [CENTER, [12, -8]], width: 3 }]);
    map.setLines([]);
    expect(ids(inside, 'oam-sdk-lines')).toEqual([]);
    map.setPosition(CENTER);
    expect(
      inside.sources['oam-sdk-position'].features[0].properties.color,
    ).toBe('#123456');
    map.setPosition(null);
    expect(ids(inside, 'oam-sdk-position')).toEqual([]);
  });

  it('takes the shapes of the API as they are', () => {
    const { map, inside } = openReady();
    const line = {
      type: 'LineString' as const,
      coordinates: [
        [-8, 12.6],
        [-7.98, 12.65],
      ] as [number, number][],
    };
    const ring = [
      [-8, 12],
      [-7, 12],
      [-7, 13],
      [-8, 12],
    ] as [number, number][];
    map.setLines([{ id: 'route', points: line }]);
    map.setZones([
      { id: 'isochrone', rings: { type: 'Polygon', coordinates: [ring] } },
      { id: 'area', rings: { type: 'MultiPolygon', coordinates: [[ring]] } },
      { id: 'mine', rings: [[[12, -8], CENTER, [13, -7], [12, -8]]] },
      { id: 'empty', rings: [] },
    ]);
    const shapes = (source: string) =>
      inside.sources[source].features.map(({ geometry }) => geometry);
    expect(shapes('oam-sdk-lines')).toEqual([line]);
    expect(shapes('oam-sdk-zones')).toEqual([
      { type: 'Polygon', coordinates: [ring] },
      { type: 'MultiPolygon', coordinates: [[ring]] },
      {
        type: 'Polygon',
        coordinates: [
          [
            [-8, 12],
            [-8.0028, 12.6392],
            [-7, 13],
            [-8, 12],
          ],
        ],
      },
    ]);
  });

  describe('pairs given longitude first', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation();
    beforeEach(() => warn.mockClear());
    afterAll(() => warn.mockRestore());

    // What `directions()` answers, near the center of the map.
    const geometry = {
      type: 'LineString' as const,
      coordinates: [
        [-8.0028, 12.6392],
        [-7.98, 12.65],
      ] as [number, number][],
    };

    it.each<[string, (map: OamMap) => unknown]>([
      [
        'setLines()',
        (map) => map.setLines([{ id: 'r', points: geometry.coordinates }]),
      ],
      [
        'setZones()',
        (map) => map.setZones([{ id: 'z', rings: [geometry.coordinates] }]),
      ],
      ['fit()', (map) => map.fit(geometry.coordinates)],
    ])('are reported by %s, once per map', (_name, draw) => {
      const { map } = openReady();
      void draw(map);
      void draw(map);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('points: route.geometry');
    });

    it('are still read latitude first', () => {
      const { map, inside } = openReady();
      map.setLines([{ id: 'r', points: geometry.coordinates }]);
      expect(
        inside.sources['oam-sdk-lines'].features[0].geometry.coordinates,
      ).toEqual([
        [12.6392, -8.0028],
        [12.65, -7.98],
      ]);
    });

    it('are not mistaken for a line in sight, a whole geometry or a line elsewhere', () => {
      const { map } = openReady();
      map.setLines([
        { id: 'pairs', points: [CENTER, [12.65, -7.98]] },
        { id: 'geometry', points: geometry },
        // Dakar: out of sight, and so is the same line the other way round.
        {
          id: 'elsewhere',
          points: [
            [14.69, -17.44],
            [14.7, -17.45],
          ],
        },
      ]);
      map.setZones([{ id: 'none', rings: [] }]);
      void map.fit([]);
      map.destroy();
      map.setLines([{ id: 'late', points: geometry.coordinates }]);
      expect(warn).not.toHaveBeenCalled();
    });
  });

  it('never writes the text of a user in the page', () => {
    const { map, inside } = openReady();
    const before = document.documentElement.innerHTML;
    const label = '<img src=x onerror=alert(1)>';
    map.setMarkers([{ id: label, point: CENTER, label }]);
    map.setTheme('dark');
    inside.loadStyle();
    expect(inside.sources['oam-sdk-markers'].features[0].properties.label).toBe(
      label,
    );
    expect(document.documentElement.innerHTML).not.toContain('onerror');
    expect(document.querySelectorAll('img')).toHaveLength(0);
    expect(before).not.toContain('onerror');
  });
});

describe('camera', () => {
  it('moves with the defaults of the other SDKs', () => {
    const { map, inside } = openReady();
    void map.moveTo([12.65, -8]);
    void map.moveTo(CENTER, { zoom: 9, bearing: 90, tilt: 40, durationMs: 0 });
    void map.zoomBy(-2);
    expect(inside.moves).toEqual([
      {
        name: 'easeTo',
        args: [
          {
            center: [-8, 12.65],
            zoom: 15,
            bearing: 0,
            pitch: 0,
            duration: 600,
          },
        ],
      },
      {
        name: 'easeTo',
        args: [
          {
            center: [-8.0028, 12.6392],
            zoom: 9,
            bearing: 90,
            pitch: 40,
            duration: 0,
          },
        ],
      },
      { name: 'zoomTo', args: [11, { duration: 250 }] },
    ]);
    // `essential` would keep the animation when the system asks for less.
    expect(JSON.stringify(inside.moves)).not.toContain('essential');
  });

  it('fits points, a route, one point or none', () => {
    const { map, inside } = openReady();
    void map.fit([]);
    expect(inside.moves).toEqual([]);
    void map.fit([CENTER, CENTER]);
    void map.fit([CENTER, [12.7, -8.1]]);
    void map.fit(
      {
        type: 'LineString',
        coordinates: [
          [-8, 12],
          [-7, 13],
        ],
      },
      { padding: { bottom: 200 }, durationMs: 100 },
    );
    expect(inside.moves).toMatchObject([
      { name: 'easeTo', args: [{ center: [-8.0028, 12.6392], zoom: 15 }] },
      {
        name: 'fitBounds',
        args: [
          [-8.1, 12.6392, -8.0028, 12.7],
          { padding: 48, duration: 600, linear: true },
        ],
      },
      {
        name: 'fitBounds',
        args: [
          [-8, 12, -7, 13],
          {
            padding: { top: 0, right: 0, bottom: 200, left: 0 },
            duration: 100,
          },
        ],
      },
    ]);
  });

  it('can be waited for, even when the map is destroyed meanwhile', async () => {
    const { map, inside } = openReady();
    const done = jest.fn();
    const move = map.moveTo(CENTER).then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    inside.arrive();
    await move;
    const interrupted = map.moveTo(CENTER);
    map.destroy();
    await expect(interrupted).resolves.toBeUndefined();
  });

  it('tells what it shows', () => {
    expect(openReady().map.visibleBounds()).toEqual([-8.1, 12.5, -7.9, 12.7]);
  });
});

describe('appearance', () => {
  it('keeps the drawings when the style changes', () => {
    const { map, inside } = openReady({ lang: 'fr' });
    expect(inside.options.style).toBe(
      'https://maps.example.org/v1/maps/styles/light?lang=fr',
    );
    map.setMarkers([{ id: 'a', point: CENTER }]);
    map.setLines([{ id: 'l', points: [CENTER, [12, -8]] }]);
    map.setZones([{ id: 'z', rings: [[CENTER, [12, -8], [13, -8]]] }]);
    map.setPosition(CENTER);
    const drawn = { ...inside.sources };
    const outline = () =>
      inside.getLayer('oam-sdk-markers')?.paint['circle-stroke-color'];
    expect(outline()).toBe('#FFFFFF');

    map.setTheme('dark');
    map.setMarkers([{ id: 'b', point: CENTER }]); // while the style loads
    inside.loadStyle();
    expect(inside.sources).toEqual({
      ...drawn,
      'oam-sdk-markers': expect.anything() as unknown,
    });
    expect(ids(inside, 'oam-sdk-markers')).toEqual(['b']);
    expect(outline()).toBe('#16110F');

    map.setLang('en');
    map.setLang();
    expect(inside.styles).toEqual([
      {
        url: 'https://maps.example.org/v1/maps/styles/dark?lang=fr',
        diff: true,
      },
      {
        url: 'https://maps.example.org/v1/maps/styles/dark?lang=en',
        diff: true,
      },
      { url: 'https://maps.example.org/v1/maps/styles/dark', diff: true },
    ]);
  });

  it('asks again for the same style only when it did not load', () => {
    const map = open();
    const inside = engine.Map.last;
    map.setTheme('light');
    expect(inside.styles).toHaveLength(1);
    expect(inside.styles[0].diff).toBe(false);
    inside.loadStyle();
    map.setTheme('light');
    expect(inside.styles).toHaveLength(1);
  });

  describe('credits', () => {
    const creditsWindow = () => document.querySelector('dialog');
    const link = (name: string) =>
      [...document.querySelectorAll<HTMLAnchorElement>('dialog a')].find(
        ({ textContent }) => textContent?.includes(name),
      );

    beforeAll(() => {
      // Missing from jsdom.
      HTMLDialogElement.prototype.showModal = function (
        this: HTMLDialogElement,
      ) {
        this.open = true;
      };
      HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
        this.open = false;
        this.dispatchEvent(new Event('close'));
      };
    });

    it('name OpenStreetMap at any time, unless told otherwise', () => {
      jest.useFakeTimers();
      const { map, inside } = openReady();
      jest.advanceTimersByTime(60_000);
      inside.fire('movestart', { originalEvent: {} });
      jest.useRealTimers();
      expect(credits()?.textContent).toBe('© OpenStreetMap');
      expect(credits()?.querySelector('svg')).not.toBeNull();
      expect(credits()?.getAttribute('aria-label')).toContain('licences');
      map.setLang('en');
      expect(credits()?.getAttribute('aria-label')).toContain('Data and');
      map.destroy();
      openReady({ showCredits: false });
      expect(credits()).toBeNull();
    });

    it('open a window with the sources, in the language of the map', () => {
      const { map } = openReady();
      expect(creditsWindow()).toBeNull();
      credits()?.click();
      expect(creditsWindow()?.open).toBe(true);
      expect(creditsWindow()?.textContent).toContain('Rues et lieux');
      expect(link('© OpenStreetMap contributors')?.href).toBe(
        'https://www.openstreetmap.org/copyright',
      );
      expect(link('OCHA COD-AB')).toBeDefined();
      expect(link('Toutes les licences')?.href).toBe(
        'https://maps.example.org/legal',
      );
      expect(link('Toutes les licences')?.target).toBe('_blank');
      document.querySelector<HTMLButtonElement>('dialog button')?.click();
      expect(creditsWindow()).toBeNull();

      map.setTheme('dark');
      map.setLang('en');
      credits()?.click();
      expect(creditsWindow()?.textContent).toContain('Streets and places');
      expect(creditsWindow()?.lang).toBe('en');
    });

    it('close their window on a press outside, and with the map', () => {
      const { map } = openReady();
      credits()?.click();
      link('OCHA')?.parentElement?.click();
      expect(creditsWindow()).not.toBeNull();
      creditsWindow()?.click();
      expect(creditsWindow()).toBeNull();
      credits()?.click();
      map.destroy();
      expect(creditsWindow()).toBeNull();
    });

    it('also work alone in a page, with another address', () => {
      const badge = createOamAttributionControl(client, {
        legalUrl: 'https://example.org/licences',
        ariaLabel: 'Sources',
      });
      document.body.append(badge.onAdd());
      expect(credits()?.getAttribute('aria-label')).toBe('Sources');
      credits()?.click();
      expect(link('Toutes')?.href).toBe('https://example.org/licences');
      badge.onRemove();
      expect(credits()).toBeNull();
      expect(creditsWindow()).toBeNull();
    });
  });

  it('has a name for screen readers', () => {
    const { map, inside } = openReady();
    const name = () => inside.canvas.getAttribute('aria-label');
    expect(name()).toBe('Carte');
    map.setLang('en');
    expect(name()).toBe('Map');
    map.destroy();
    openReady({ label: 'Nos boutiques' }).map.setLang('en');
    expect(engine.Map.last.canvas.getAttribute('aria-label')).toBe(
      'Nos boutiques',
    );
  });
});

describe('events', () => {
  it('is ready once, also for a late listener', async () => {
    const map = open();
    const early = jest.fn();
    const late = jest.fn();
    const gone = jest.fn();
    map.on('ready', early);
    expect(early).not.toHaveBeenCalled();
    engine.Map.last.loadStyle();
    map.setTheme('dark');
    engine.Map.last.loadStyle();
    map.on('ready', late);
    map.on('ready', gone)();
    await Promise.resolve();
    expect(early.mock.calls).toEqual([[map]]);
    expect(late.mock.calls).toEqual([[map]]);
    expect(gone).not.toHaveBeenCalled();
  });

  it('sends a click on a marker instead of a click', () => {
    const { map, inside } = openReady();
    const click = jest.fn();
    const markerClick = jest.fn();
    const markers = [
      { id: 'far', point: [12, -8] as const },
      { id: 'near', point: [12, -3] as const, label: 'Boutique' },
      { id: 'elsewhere', point: [12, -4] as const },
    ];
    map.setMarkers(markers);
    map.on('click', click);
    inside.under = ['far', 'near'];

    inside.press('click', [-4, 12]);
    expect(click.mock.calls).toEqual([[{ latitude: 12, longitude: -4 }]]);

    const stop = map.on('markerclick', markerClick);
    inside.press('click', [-4, 12]);
    expect(markerClick.mock.calls).toEqual([[markers[1]]]);
    expect(click).toHaveBeenCalledTimes(1);
    expect(inside.queried).toEqual([
      [
        [-12, 4],
        [4, 20],
      ],
      {
        layers: [
          'oam-sdk-markers',
          'oam-sdk-markers-icon',
          'oam-sdk-markers-picture',
          'oam-sdk-markers-label',
        ],
      },
    ]);
    inside.fire('mouseenter');
    expect(inside.canvas.style.cursor).toBe('pointer');
    inside.fire('mouseleave');
    expect(inside.canvas.style.cursor).toBe('');

    inside.under = [];
    inside.press('click', [-4, 12]);
    stop();
    inside.under = ['near'];
    inside.press('click', [-4, 12]);
    expect(click).toHaveBeenCalledTimes(3);
    expect(markerClick).toHaveBeenCalledTimes(1);
  });

  it('does not take the end of a long press for a click', () => {
    const { map, inside } = openReady();
    const now = jest.spyOn(performance, 'now').mockReturnValue(1000);
    const click = jest.fn();
    const longpress = jest.fn();
    map.on('click', click);
    map.on('longpress', longpress);
    inside.press('contextmenu', [-8, 12], false); // a finger
    now.mockReturnValue(3000);
    inside.fire('touchend');
    inside.press('click', [-8, 12]);
    expect(longpress.mock.calls).toEqual([[{ latitude: 12, longitude: -8 }]]);
    expect(click).not.toHaveBeenCalled();
    now.mockReturnValue(3600);
    inside.press('click', [-8, 12]);
    inside.press('contextmenu', [-8, 12]); // a mouse
    inside.press('click', [-8, 12]);
    expect(longpress).toHaveBeenCalledTimes(2);
    expect(click).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it('tells a move of the user from a move of the application', () => {
    const { map, inside } = openReady();
    const usermove = jest.fn();
    map.on('usermove', usermove);
    inside.fire('movestart');
    expect(usermove).not.toHaveBeenCalled();
    inside.fire('movestart', { originalEvent: {} });
    expect(usermove).toHaveBeenCalledTimes(1);
  });

  it('gives the errors to the listener, or to the console', () => {
    const consoleError = jest.spyOn(console, 'error').mockReturnValue();
    const { map, inside } = openReady();
    const failure = new Error('Unauthorized');
    inside.fire('error', { error: failure });
    expect(consoleError).toHaveBeenCalledWith(failure);
    const onError = jest.fn();
    map.on('error', onError);
    inside.fire('error', { error: { message: 'No tile' } });
    expect(onError).toHaveBeenCalledWith(new Error('No tile'));
    expect(consoleError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('goes on when a listener fails', () => {
    const later = jest.spyOn(globalThis, 'queueMicrotask').mockReturnValue();
    const { map, inside } = openReady();
    const second = jest.fn();
    map.on('click', () => {
      throw new Error('mine');
    });
    map.on('click', second);
    inside.press('click', [-8, 12]);
    expect(second).toHaveBeenCalled();
    expect(later.mock.calls[0][0]).toThrow('mine');
    later.mockRestore();
  });
});

describe('destroy()', () => {
  it('gives the page back, and later calls do nothing', async () => {
    const before = document.body.innerHTML;
    const { map, inside } = openReady();
    const click = jest.fn();
    map.on('click', click);
    map.destroy();
    map.destroy();
    expect(inside.removed).toBe(true);
    expect(document.body.innerHTML).toBe(before);
    expect(map.maplibre).toBeNull();
    expect(map.visibleBounds()).toBeNull();

    map.setMarkers([{ id: 'a', point: 'nowhere' }]);
    map.setLines([]);
    map.setZones([]);
    map.setPosition(CENTER);
    map.setTheme('dark');
    map.setLang('en');
    map.on('ready', click)();
    await Promise.all([
      map.moveTo('nowhere'),
      map.fit([CENTER]),
      map.zoomBy(1),
    ]);
    inside.press('click', [-8, 12]);
    expect(click).not.toHaveBeenCalled();
    expect(inside.moves).toEqual([]);
    expect(inside.styles).toEqual([]);
    expect(() => open()).not.toThrow();
  });

  it('can be called by a listener', () => {
    const { map, inside } = openReady();
    const second = jest.fn();
    map.on('click', () => map.destroy());
    map.on('click', second);
    inside.press('click', [-8, 12]);
    expect(second).not.toHaveBeenCalled();
  });
});

describe('page', () => {
  it('sends the key to the OpenAfricaMaps server only', () => {
    open();
    const { style, transformRequest } = engine.Map.last.options;
    expect(style).not.toContain('public-key');
    const headers = (url: string) => transformRequest(url).headers;
    const key = { Authorization: 'Bearer public-key' };
    expect(headers(style)).toEqual(key);
    expect(headers('https://maps.example.org/v1/maps/tiles/a/1/2/3')).toEqual(
      key,
    );
    for (const url of [
      'https://tiles.example.com/1/2/3',
      'https://maps.example.org.evil.test/v1',
      'https://maps.example.org:8443/v1',
      'http://maps.example.org/v1',
      'data:image/png;base64,AA',
    ]) {
      expect(headers(url)).toBeUndefined();
    }
  });

  it('brings its worker, or takes the one of the site', () => {
    open().destroy();
    expect(engine.setWorkerUrl).toHaveBeenLastCalledWith('blob:worker');
    open({ workerUrl: '/worker.mjs' });
    expect(engine.setWorkerUrl).toHaveBeenLastCalledWith('/worker.mjs');
  });

  it('adds its styles once', () => {
    open().destroy();
    open();
    const styles = document.querySelectorAll('style[data-oam-map-styles]');
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toContain('.maplibregl-map');
  });
});
