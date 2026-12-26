import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react-native';
import {
  OamApiError,
  OamClient,
  OamPlacesList,
  OamSearchField,
  RouteDrive,
  formatDistance,
  useOamSuggestions,
  type OamSearchFieldProps,
  type PlaceItem,
} from '../src';

jest.mock('@maplibre/maplibre-react-native', () => ({}));

const POINT = { latitude: 12.6392, longitude: -8.0028 };

const client = new OamClient({ baseUrl: 'https://maps.test' });
const autocomplete = jest.spyOn(client, 'autocomplete');

const answer = (...items: object[]) =>
  ({ data: items, meta: {}, attribution: [] }) as unknown as Awaited<
    ReturnType<OamClient['autocomplete']>
  >;

const STREET = {
  id: 'w1',
  name: 'Rue 14',
  displayName: 'Rue 14, Hamdallaye, Bamako',
  location: POINT,
};

beforeEach(() => {
  jest.useFakeTimers();
  autocomplete.mockReset().mockResolvedValue(answer(STREET));
});
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe('OamSearchField', () => {
  const show = (props: Partial<OamSearchFieldProps> = {}) =>
    render(
      <OamSearchField
        client={client}
        onSelect={jest.fn()}
        placeholder="Où ?"
        {...props}
      />,
    );
  const type = (text: string) =>
    fireEvent.changeText(screen.getByPlaceholderText('Où ?'), text);

  it('searches once the user stops typing', async () => {
    await show({ near: [12.6, -8], country: 'ml', lang: 'fr' });
    await type('ru');
    await wait(500);
    expect(autocomplete).not.toHaveBeenCalled();
    await type('rue');
    await wait(100);
    await type('rue 14');
    await wait(250);
    expect(autocomplete.mock.calls).toEqual([
      [
        {
          q: 'rue 14',
          at: [12.6, -8],
          country: 'ml',
          lang: 'fr',
          limit: 6,
          worldwide: undefined,
        },
      ],
    ]);
    expect(screen.getByText('Rue 14')).toBeTruthy();
    expect(screen.getByText('Hamdallaye, Bamako')).toBeTruthy();
  });

  it('gives the choice and does not search it again', async () => {
    const onSelect = jest.fn();
    await show({ onSelect });
    await type('rue 14');
    await wait(250);
    await fireEvent.press(screen.getByText('Rue 14'));
    await wait(1000);
    expect(onSelect).toHaveBeenCalledWith({
      id: 'w1',
      name: 'Rue 14',
      detail: 'Hamdallaye, Bamako',
      point: POINT,
    });
    expect(screen.getByDisplayValue('Rue 14, Hamdallaye, Bamako')).toBeTruthy();
    expect(screen.queryByText('Rue 14')).toBeNull();
    expect(autocomplete).toHaveBeenCalledTimes(1);
  });

  it('leaves out what has no place on a map', async () => {
    autocomplete.mockResolvedValue(
      answer({ id: 'a', name: 'Kidal', location: null }, STREET),
    );
    await show();
    await type('kidal');
    await wait(250);
    expect(screen.queryByText('Kidal')).toBeNull();
  });

  it('ignores an answer that comes late', async () => {
    let late: (value: ReturnType<typeof answer>) => void = () => undefined;
    autocomplete.mockReturnValueOnce(
      new Promise((resolve) => {
        late = resolve;
      }),
    );
    await show();
    await type('bama');
    await wait(250);
    await type('rue 14');
    await wait(250);
    await act(async () => {
      late(answer({ id: 'b', name: 'Bamako', location: POINT }));
      await Promise.resolve();
    });
    expect(screen.queryByText('Bamako')).toBeNull();
    expect(screen.getByText('Rue 14')).toBeTruthy();
  });

  it('asks the pack without a network, not when the API refuses', async () => {
    const fallback = jest
      .fn()
      .mockResolvedValue([
        { id: 'n1', name: 'Hôpital', detail: null, point: POINT },
      ]);
    const onError = jest.fn();
    autocomplete.mockRejectedValueOnce(new TypeError('Network request failed'));
    await show({ fallback, onError });
    await type('hopital');
    await wait(250);
    expect(fallback).toHaveBeenCalledWith('hopital', undefined);
    expect(screen.getByText('Hôpital')).toBeTruthy();

    const refusal = new OamApiError('INVALID_KEY', 'No', 401);
    autocomplete.mockRejectedValueOnce(refusal);
    await type('hopital gab');
    await wait(250);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls).toEqual([[refusal]]);
    expect(screen.queryByText('Hôpital')).toBeNull();
  });
});

it('does not search again because the user moved', async () => {
  const { rerender, unmount } = await renderHook(
    ({ near }: { near: [number, number] }) =>
      useOamSuggestions(client, 'rue 14', { near }),
    { initialProps: { near: [12.6, -8] as [number, number] } },
  );
  await wait(250);
  await rerender({ near: [12.7, -8] });
  await wait(1000);
  expect(autocomplete).toHaveBeenCalledTimes(1);
  await unmount();
});

const PLACE = {
  id: 'n1',
  name: 'Pharmacie du Fleuve',
  location: POINT,
  address: null,
  category: { name: 'Pharmacie' },
  isOpenNow: true,
  geo: { locality: { name: 'Bolibana' } },
  distanceMeters: 1234,
} as unknown as PlaceItem;

it('lists places', async () => {
  const onPress = jest.fn();
  await render(
    <OamPlacesList
      closedLabel="Fermé"
      onPress={onPress}
      openLabel="Ouvert"
      places={[
        PLACE,
        {
          ...PLACE,
          id: 'n2',
          name: 'Sans horaire',
          isOpenNow: null,
          distanceMeters: undefined,
        },
      ]}
    />,
  );
  expect(screen.getByText('Pharmacie · Bolibana · Ouvert')).toBeTruthy();
  expect(screen.getByText('Pharmacie · Bolibana')).toBeTruthy();
  expect(screen.getByText('1.2 km')).toBeTruthy();
  await fireEvent.press(screen.getByText('Pharmacie du Fleuve'));
  expect(onPress).toHaveBeenCalledWith(PLACE);
});

it('writes distances', () => {
  expect([4, 83, 995, 9949, 34_400].map(formatDistance)).toEqual([
    '0 m',
    '80 m',
    '1.0 km',
    '9.9 km',
    '34 km',
  ]);
});

it('drives along a line', () => {
  const drive = new RouteDrive([
    [12, -8],
    [12.001, -8],
    [12.001, -7.999],
  ]);
  expect(drive.lengthMeters).toBeCloseTo(219.96, 1);
  const half = drive.at(55.6);
  expect(half.point.latitude).toBeCloseTo(12.0005, 5);
  expect(half.heading).toBeCloseTo(0);
  expect(drive.at(150).heading).toBeCloseTo(90, 3);
  expect(drive.at(9999).point).toEqual({ latitude: 12.001, longitude: -7.999 });
  expect(() => new RouteDrive([[12, -8]])).toThrow(RangeError);
});
