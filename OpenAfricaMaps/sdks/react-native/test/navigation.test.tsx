import { act, renderHook } from '@testing-library/react-native';
import {
  OamClient,
  useNavigation,
  type NavigationHandlers,
  type Route,
} from '../src';

jest.mock('@maplibre/maplibre-react-native', () => ({}));

type Answer = Awaited<ReturnType<OamClient['navigation']>>;

const START = [12.64, -8] as const;
/** About 1.1 km to the north. */
const END = [12.65, -8] as const;

const maneuver = (
  type: 'depart' | 'arrive',
  [latitude, longitude]: readonly [number, number],
  distanceMeters: number,
) => ({
  type,
  streetName: null,
  distanceMeters,
  durationSeconds: distanceMeters / 10,
  location: { latitude, longitude },
  importance: 'normal' as const,
  instruction: type,
  voiceInstruction: type,
});

const route = (): Route => ({
  distanceMeters: 1112,
  durationSeconds: 111,
  geometry: {
    type: 'LineString',
    coordinates: [
      [START[1], START[0]],
      [END[1], END[0]],
    ],
  },
  legs: [
    {
      distanceMeters: 1112,
      durationSeconds: 111,
      maneuvers: [maneuver('depart', START, 0), maneuver('arrive', END, 1112)],
    },
  ],
});
const answer = () =>
  ({
    data: { engine: 'osrm', routes: [route()] },
    meta: {},
    attribution: [],
  }) as unknown as Answer;

const client = new OamClient({ baseUrl: 'https://maps.test' });
const request = jest.spyOn(client, 'navigation');

beforeEach(() => request.mockReset().mockResolvedValue(answer()));

async function show(handlers: NavigationHandlers = {}) {
  let renders = 0;
  const hook = await renderHook(
    (props: NavigationHandlers) => {
      renders += 1;
      return useNavigation(client, props);
    },
    { initialProps: handlers },
  );
  return { ...hook, renders: () => renders };
}

it('guides to the arrival', async () => {
  let clock = 1_750_000_000_000;
  const onArrival = jest.fn();
  const old = jest.fn();
  const onAnnouncement = jest.fn();
  const { result, rerender } = await show({ onArrival: old });
  expect(result.current).toMatchObject({ state: null, route: null });

  await act(() =>
    result.current.start({
      from: START,
      destination: END,
      mode: 'motorcycle',
      now: () => clock,
    }),
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toMatchObject({ mode: 'motorcycle' });
  expect(result.current.route?.distanceMeters).toBe(1112);
  expect(result.current.state?.status).toBe('navigating');

  // The handlers of the last render are the ones called.
  await rerender({ onArrival, onAnnouncement });
  for (let meters = 0; meters <= 1112; meters += 20) {
    clock += 2000;
    await act(() =>
      result.current.updatePosition(
        START[0] + meters / 111_195,
        START[1],
        0,
        10,
      ),
    );
    if (meters === 500) {
      expect(result.current.state?.remainingDistanceMeters).toBeCloseTo(
        612,
        -1,
      );
    }
  }
  expect(result.current.state?.status).toBe('arrived');
  expect(onArrival).toHaveBeenCalledTimes(1);
  expect(old).not.toHaveBeenCalled();
  expect(onAnnouncement).toHaveBeenCalled();
});

it('takes the routes already shown', async () => {
  const { result } = await show();
  const known = route();
  await act(() =>
    result.current.start({ from: START, destination: END, routes: [known] }),
  );
  expect(request).not.toHaveBeenCalled();
  expect(result.current.route).toBe(known);
});

it('gives the error of the client and can start again', async () => {
  const { result } = await show();
  request.mockRejectedValueOnce(new TypeError('Network request failed'));
  await act(() =>
    expect(
      result.current.start({ from: START, destination: END }),
    ).rejects.toThrow('Network request failed'),
  );
  expect(result.current).toMatchObject({ state: null, route: null });
  await act(() => result.current.start({ from: START, destination: END }));
  expect(result.current.state?.status).toBe('navigating');
});

it('refuses a bad destination without losing the trip under way', async () => {
  const { result } = await show();
  await act(() => result.current.start({ from: START, destination: END }));
  await act(() =>
    expect(
      result.current.start({
        from: START,
        destination: [12.65, 200],
      }),
    ).rejects.toThrow(),
  );
  expect(result.current.state?.status).toBe('navigating');
});

it('forgets a trip that was stopped or replaced', async () => {
  let late: (value: Answer) => void = () => undefined;
  const { result } = await show();
  request.mockReturnValueOnce(
    new Promise((resolve) => {
      late = resolve;
    }),
  );
  let first = Promise.resolve();
  await act(() => {
    first = result.current.start({ from: START, destination: END });
  });
  await act(() => result.current.start({ from: END, destination: START }));
  const { state } = result.current;
  await act(async () => {
    late(answer());
    await first;
  });
  expect(result.current.state).toBe(state);

  await act(() => result.current.stop());
  expect(result.current).toMatchObject({ state: null, route: null });
  await act(() => result.current.updatePosition(...START));
  expect(result.current.state).toBeNull();
});

it('stops with the screen', async () => {
  const onArrival = jest.fn();
  const { result, unmount, renders } = await show({ onArrival });
  await act(() => result.current.start({ from: START, destination: END }));
  const { updatePosition } = result.current;
  const before = renders();
  await unmount();
  updatePosition(...END);
  expect(onArrival).not.toHaveBeenCalled();
  expect(renders()).toBe(before);
});
