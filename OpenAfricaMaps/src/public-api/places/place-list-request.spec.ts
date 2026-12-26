import { PublicApiError } from '../public-api.errors';
import { parsePlacesListQuery } from './place-list-request';

describe('parsePlacesListQuery : source', () => {
  it('accepte une origine connue, sans tenir compte de la casse', () => {
    expect(parsePlacesListQuery({ source: 'CUSTOM' }).source).toBe('custom');
    expect(parsePlacesListQuery({}).source).toBeUndefined();
  });

  it('refuse une origine inconnue', () => {
    expect(() => parsePlacesListQuery({ source: 'google' })).toThrow(
      PublicApiError,
    );
  });
});
