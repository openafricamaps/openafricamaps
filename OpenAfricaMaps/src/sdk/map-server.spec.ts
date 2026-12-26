import * as sdk from '../../sdks/sdk/src';

/** On a server there is no page. `check-dist.mjs` checks the built package. */

const loaded = jest.fn();
jest.mock('../../sdks/sdk/src/map/engine', () => {
  loaded();
  return {};
});

it('imports on a server, where only creating a map fails', () => {
  expect(typeof document).toBe('undefined');
  expect(sdk).not.toHaveProperty('OamMap');
  expect(loaded).not.toHaveBeenCalled();

  const { OamMap } = jest.requireActual<
    typeof import('../../sdks/sdk/src/map')
  >('../../sdks/sdk/src/map');
  expect(loaded).toHaveBeenCalledTimes(1);
  const client = new sdk.OamClient({ baseUrl: 'https://maps.example.org' });
  expect(
    () => new OamMap('#map', { client, center: [12.6392, -8.0028] }),
  ).toThrow('needs a browser');
});
