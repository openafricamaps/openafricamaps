/** @jest-environment jsdom */
import type { OamMap } from '../../sdks/sdk/src/map';
import * as engine from '../../test/support/fake-engine';

/** The script of `<x-oam-map>`, in the Laravel SDK. */

jest.mock('../../sdks/sdk/src/map/engine', () =>
  jest.requireActual<typeof import('../../test/support/fake-engine')>(
    '../../test/support/fake-engine',
  ),
);

type MapElement = HTMLElement & { oamMap?: OamMap };
type Maps = { refresh: () => void };

const maps = () => (globalThis as unknown as { OamMaps: Maps }).OamMaps;

const NOTHING = {
  url: 'https://maps.example.org/v1',
  key: 'public-key',
  theme: 'light',
  lang: null,
  label: null,
  center: null,
  zoom: null,
  markers: [],
  lines: [],
  zones: [],
  position: null,
};

function add(settings: Record<string, unknown> = {}): MapElement {
  const element = document.createElement('div');
  element.dataset.oamMap = JSON.stringify({ ...NOTHING, ...settings });
  element.innerHTML = '<div class="oam-map-canvas"></div>';
  document.body.append(element);
  return element;
}

beforeAll(() => {
  // Missing from jsdom.
  URL.createObjectURL = jest.fn(() => 'blob:worker');
  add({ zoom: 4 });
  jest.requireActual('../../sdks/laravel/resources/js/oam-map');
});

beforeEach(() => {
  document.body.innerHTML = '';
  maps().refresh();
});

it('opens the maps already in the page', () => {
  expect(engine.Map.last.options.zoom).toBe(4);
});

it('opens a map as the page describes it', () => {
  const created = jest.fn<void, [Event]>();
  document.addEventListener('oam-map:created', created, { once: true });
  const element = add({
    theme: 'dark',
    lang: 'fr',
    label: 'Nos boutiques',
    center: [12.6392, -8.0028],
    markers: [{ id: 'a', point: [12.65, -8], label: '<b>Shop</b>' }],
    lines: [
      {
        id: 'route',
        points: {
          type: 'LineString',
          coordinates: [
            [-8, 12.6],
            [-7.9, 12.7],
          ],
        },
      },
    ],
    position: [12.64, -8.01],
  });
  maps().refresh();
  const inside = engine.Map.last;
  expect(inside.options).toMatchObject({
    style: 'https://maps.example.org/v1/maps/styles/dark?lang=fr',
    center: [-8.0028, 12.6392],
    zoom: 13,
    locale: { 'Map.Title': 'Nos boutiques' },
  });
  expect(
    inside.options.transformRequest('https://maps.example.org/v1/a').headers,
  ).toEqual({ Authorization: 'Bearer public-key' });
  expect(inside.moves).toEqual([]);

  inside.loadStyle();
  expect(inside.sources['oam-sdk-markers'].features[0]).toMatchObject({
    geometry: { coordinates: [-8, 12.65] },
    properties: { id: 'a', label: '<b>Shop</b>' },
  });
  expect(inside.sources['oam-sdk-lines'].features).toHaveLength(1);
  expect(inside.sources['oam-sdk-position'].features).toHaveLength(1);

  const event = created.mock.calls[0][0] as CustomEvent<{ map: OamMap }>;
  expect(event.target).toBe(element);
  expect(event.detail.map).toBe(element.oamMap);
});

it('goes around what it shows when no center is given', () => {
  add({
    markers: [{ id: 'a', point: [12.65, -8], label: '' }],
    zones: [
      {
        id: 'z',
        rings: { type: 'MultiPolygon', coordinates: [[[[-7, 12]]]] },
      },
    ],
  });
  maps().refresh();
  expect(engine.Map.last.moves[0]).toMatchObject({
    name: 'fitBounds',
    args: [[-8, 12, -7, 12.65], { duration: 0 }],
  });

  add();
  maps().refresh();
  expect(engine.Map.last.options).toMatchObject({ center: [17, 2], zoom: 2.5 });
  expect(engine.Map.last.moves).toEqual([]);
});

it('never comes closer than the zoom given', () => {
  const setZoom = jest.fn();
  Object.assign(engine.Map.prototype, { setZoom });
  add({ zoom: 10, markers: [{ id: 'a', point: [12.65, -8], label: '' }] });
  maps().refresh();
  expect(setZoom).toHaveBeenCalledWith(10);
});

it('has buttons to zoom', () => {
  document.documentElement.lang = 'fr';
  const element = add({ center: [12, -8] });
  maps().refresh();
  element.querySelector<HTMLElement>('[aria-label="Zoomer"]')!.click();
  element.querySelector<HTMLElement>('[aria-label="Dézoomer"]')!.click();
  expect(engine.Map.last.moves.map(({ args }) => args[0])).toEqual([14, 12]);
});

it('closes the maps taken out of the page, and opens each one once', () => {
  const element = add();
  maps().refresh();
  const inside = engine.Map.last;
  maps().refresh();
  expect(engine.Map.last).toBe(inside);
  element.remove();
  maps().refresh();
  expect(inside.removed).toBe(true);
});

it('opens the other maps when one cannot', () => {
  const error = jest.spyOn(console, 'error').mockImplementation();
  add({ center: [120, 0] });
  const good = add();
  maps().refresh();
  expect(error).toHaveBeenCalledTimes(1);
  expect(good.oamMap).toBeDefined();
  error.mockRestore();
});
