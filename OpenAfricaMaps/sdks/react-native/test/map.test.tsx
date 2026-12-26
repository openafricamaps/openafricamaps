import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Linking } from 'react-native';
import {
  OamClient,
  OamMap,
  type OamMapController,
  type OamMapProps,
} from '../src';
import { fakeMap } from './support/fake-maplibre';

jest.mock(
  '@maplibre/maplibre-react-native',
  () =>
    jest.requireActual<typeof import('./support/fake-maplibre')>(
      './support/fake-maplibre',
    ).fakeMapLibre,
);

const CENTER = [12.6392, -8.0028] as const;
const client = new OamClient({ baseUrl: 'https://maps.test', apiKey: 'k' });

const map = (props: Partial<OamMapProps> = {}) => (
  <OamMap client={client} center={CENTER} {...props} />
);

beforeEach(() => {
  fakeMap.sources.clear();
  fakeMap.stops.length = 0;
});

it('draws what it is given, longitude first', async () => {
  const { rerender } = await render(
    map({
      theme: 'dark',
      lang: 'fr',
      markers: [{ id: 'a', point: { latitude: 12.6, longitude: -8 } }],
      lines: [
        { id: 'route', points: [CENTER, '12.65,-7.98'] },
        { id: 'too-short', points: [CENTER] },
      ],
      position: CENTER,
    }),
  );
  expect(fakeMap.props.mapStyle).toBe(
    'https://maps.test/v1/maps/styles/dark?lang=fr&key=k',
  );
  expect(fakeMap.camera).toEqual({
    initialViewState: { center: [-8.0028, 12.6392], zoom: 13 },
  });
  expect(
    fakeMap.sources.get('oam-sdk-markers')?.data.features[0],
  ).toMatchObject({ geometry: { type: 'Point', coordinates: [-8, 12.6] } });
  expect(fakeMap.idsIn('oam-sdk-lines')).toEqual(['route']);
  expect(fakeMap.idsIn('oam-sdk-position')).toEqual(['position']);
  expect([...fakeMap.sources.values()].flatMap(({ layers }) => layers)).toEqual(
    [
      'oam-sdk-zones',
      'oam-sdk-zones-outline',
      'oam-sdk-lines-outline',
      'oam-sdk-lines',
      'oam-sdk-markers',
      'oam-sdk-markers-label',
      'oam-sdk-position-halo',
      'oam-sdk-position',
    ],
  );

  const { initialViewState } = fakeMap.camera;
  await rerender(
    map({ center: [0, 0], markers: [{ id: 'b', point: CENTER }] }),
  );
  expect(fakeMap.idsIn('oam-sdk-markers')).toEqual(['b']);
  expect(fakeMap.idsIn('oam-sdk-position')).toEqual([]);
  expect(fakeMap.camera.initialViewState).toBe(initialViewState);
});

it('takes the shapes of the API as they are', async () => {
  const geometry = {
    type: 'LineString' as const,
    coordinates: [
      [-8, 12.6],
      [-7.98, 12.65],
    ] as [number, number][],
  };
  const ring: [number, number][] = [
    [-8, 12],
    [-7, 12],
    [-7, 13],
    [-8, 12],
  ];
  await render(
    map({
      lines: [{ id: 'route', points: geometry }],
      zones: [
        { id: 'isochrone', rings: { type: 'Polygon', coordinates: [ring] } },
        {
          id: 'boundary',
          rings: { type: 'MultiPolygon', coordinates: [[ring]] },
        },
        { id: 'mine', rings: [[[12, -8], CENTER, [13, -7], [12, -8]]] },
        { id: 'empty', rings: [] },
      ],
    }),
  );
  const shapes = (source: string) =>
    fakeMap.sources.get(source)?.data.features.map((one) => one.geometry);
  expect(shapes('oam-sdk-lines')).toEqual([geometry]);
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

it('shows a style of the device instead of the one of the server', async () => {
  await render(map({ mapStyle: '{"version":8}' }));
  expect(fakeMap.props.mapStyle).toBe('{"version":8}');
});

it('is ready once, even when the theme changes', async () => {
  const onReady = jest.fn();
  const ref = createRef<OamMapController>();
  const { rerender } = await render(map({ onReady, ref }));
  expect(onReady).not.toHaveBeenCalled();
  fakeMap.send('onDidFinishLoadingStyle');
  await rerender(map({ onReady, ref, theme: 'dark' }));
  fakeMap.send('onDidFinishLoadingStyle');
  expect(onReady).toHaveBeenCalledTimes(1);
  expect(onReady).toHaveBeenCalledWith(ref.current);
});

it('says what was pressed', async () => {
  const onPress = jest.fn();
  const onLongPress = jest.fn();
  const onMarkerPress = jest.fn();
  const onUserMove = jest.fn();
  const marker = { id: 'a', point: CENTER };
  await render(
    map({
      markers: [marker],
      onPress,
      onLongPress,
      onMarkerPress,
      onUserMove,
    }),
  );
  await act(() => fakeMap.send('onPress', { lngLat: [-8, 12.6] }));
  expect(onPress).toHaveBeenCalledWith({ latitude: 12.6, longitude: -8 });
  await act(() => fakeMap.send('onLongPress', { lngLat: [-8, 12.6] }));
  expect(onLongPress).toHaveBeenCalledWith({ latitude: 12.6, longitude: -8 });

  await act(() =>
    expect(fakeMap.pressIn('oam-sdk-markers', [{ id: 'a' }])).toBe(true),
  );
  await act(() => fakeMap.pressIn('oam-sdk-markers', [{ id: 'gone' }]));
  expect(onMarkerPress.mock.calls).toEqual([[marker]]);

  await act(() =>
    fakeMap.send('onRegionWillChange', { userInteraction: false }),
  );
  expect(onUserMove).not.toHaveBeenCalled();
  await act(() =>
    fakeMap.send('onRegionWillChange', { userInteraction: true }),
  );
  expect(onUserMove).toHaveBeenCalledTimes(1);
});

it('lets the map have the press when nobody waits for markers', async () => {
  await render(map({ markers: [{ id: 'a', point: CENTER }] }));
  expect(fakeMap.sources.get('oam-sdk-markers')?.onPress).toBeUndefined();
});

it('moves the camera, until the map is closed', async () => {
  const ref = createRef<OamMapController>();
  const { unmount } = await render(map({ ref }));
  const controller = ref.current!;
  await controller.moveTo(CENTER, { tilt: 30 });
  await controller.fit([]);
  await controller.fit([CENTER]);
  await controller.fit([CENTER, [12.65, -7.98]], { padding: { top: 100 } });
  await controller.zoomBy(-1);
  expect(fakeMap.stops).toEqual([
    {
      center: [-8.0028, 12.6392],
      zoom: 15,
      bearing: 0,
      pitch: 30,
      duration: 600,
      easing: 'ease',
    },
    expect.objectContaining({ center: [-8.0028, 12.6392], zoom: 15 }),
    {
      bounds: [-8.0028, 12.6392, -7.98, 12.65],
      padding: { top: 100 },
      duration: 600,
      easing: 'ease',
    },
    { zoom: 11, duration: 250, easing: 'ease' },
  ]);
  expect(await controller.visibleBounds()).toEqual([-8.1, 12.5, -7.9, 12.7]);

  await unmount();
  await controller.moveTo(CENTER);
  await controller.zoomBy(1);
  expect(await controller.visibleBounds()).toBeNull();
  expect(fakeMap.stops).toHaveLength(4);
});

describe('credits', () => {
  const link = () => screen.getByRole('link', { name: /OpenStreetMap/ });
  const text = () => screen.queryByText(/OpenStreetMap/);
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  let openURL: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    openURL.mockRestore();
  });

  it('name OpenStreetMap for five seconds, then only the icon stays', async () => {
    const { rerender } = await render(map());
    await wait(4999);
    expect(text()).not.toBeNull();
    await wait(1);
    expect(text()).toBeNull();
    await act(() => fireEvent.press(link()));
    expect(openURL).toHaveBeenCalledWith('https://maps.test/legal');
    await rerender(map({ showCredits: false }));
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('keep the icon only once the user touches the map', async () => {
    await render(map());
    await act(() =>
      fakeMap.send('onRegionWillChange', { userInteraction: false }),
    );
    expect(text()).not.toBeNull();
    await act(() =>
      fakeMap.send('onRegionWillChange', { userInteraction: true }),
    );
    expect(text()).toBeNull();
    expect(link()).toBeTruthy();
  });

  it('show the licence in the app when the map works without a network', async () => {
    await render(map({ mapStyle: '{}' }));
    await act(() => fakeMap.send('onPress', { lngLat: [-8, 12.6] }));
    await act(() => fireEvent.press(link()));
    expect(screen.getByText(/ODbL 1\.0/)).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
    await act(() => fireEvent.press(link()));
    expect(openURL).toHaveBeenCalledWith('https://maps.test/legal');
    await wait(10_000);
    expect(text()).toBeNull();
  });
});
