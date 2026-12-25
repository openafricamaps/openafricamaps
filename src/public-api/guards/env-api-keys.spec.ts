import { readEnvApiKeys, REMOVED_KEY_SETTINGS } from './env-api-keys';

describe('readEnvApiKeys', () => {
  it('reads keys separated by commas, semicolons or line breaks', () => {
    expect(readEnvApiKeys({ OAM_API_KEYS: ' a, b;c\nd ,, ' })).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
    expect(readEnvApiKeys({})).toEqual([]);
  });

  it.each(REMOVED_KEY_SETTINGS)(
    'refuses %s, without repeating its value',
    (name) => {
      const read = () =>
        readEnvApiKeys({ [name]: 'pk_value', OAM_API_KEYS: 'k' });
      expect(read).toThrow(name);
      expect(read).toThrow('/v1/admin/console/keys');
      expect(read).not.toThrow('pk_value');
    },
  );

  it('ignores removed settings left empty in .env', () => {
    const env = Object.fromEntries(REMOVED_KEY_SETTINGS.map((n) => [n, ' ']));
    expect(readEnvApiKeys({ ...env, OAM_API_KEYS: 'k' })).toEqual(['k']);
  });

  it('refuses options written after a key: they used to restrict it', () => {
    const read = () =>
      readEnvApiKeys({ OAM_API_KEYS: 'top-secret|scopes=tiles,styles' });
    expect(read).toThrow('OAM_API_KEYS');
    expect(read).not.toThrow('top-secret');
  });
});
