import { fireEvent, screen } from '@testing-library/react-native';
import { SearchScreen } from '@/features/client/search';
import { useTrip } from '@/state/trip';
import { serve, show } from './world';

describe('recherche', () => {
  // La forme des réponses du service, réduite à ce que le SDK lit.
  const found = (id: string, name: string, latitude: number, longitude: number) => ({
    source: 'osm',
    type: 'aerodrome',
    id: `place:${id}`,
    name,
    displayName: `${name}, Mali`,
    countryCode: 'ml',
    location: { latitude, longitude },
    confidence: null,
    address: { country: 'Mali', countryCode: 'ml' },
    matchedSubstrings: [],
  });

  it('cache les lieux du même nom loin de Bamako, et choisit la destination', async () => {
    serve({
      'GET /v1/places/autocomplete': {
        body: {
          data: [
            found('1', 'Aéroport de Kidal', 18.43, 1.41),
            found('2', 'Aéroport de Bamako', 12.5335, -7.9499),
          ],
        },
      },
    });
    await show(<SearchScreen end="dropoff" />);
    await fireEvent.changeText(screen.getByTestId('recherche'), 'aéroport');
    await fireEvent.press(await screen.findByText('Aéroport de Bamako', {}, { timeout: 4_000 }));
    expect(screen.queryByText('Aéroport de Kidal')).toBeNull();
    expect(useTrip.getState().dropoff).toMatchObject({ name: 'Aéroport de Bamako', latitude: 12.5335 });
  });

  it('dit que la recherche ne répond pas, et laisse poser le point', async () => {
    serve({ 'GET /v1/places/autocomplete': 'offline' });
    await show(<SearchScreen end="dropoff" />);
    await fireEvent.changeText(screen.getByTestId('recherche'), 'marché');
    expect(await screen.findByText(/recherche ne répond pas/i, {}, { timeout: 8_000 })).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Montrer sur la carte'));
    expect(useTrip.getState().placing).toBe('dropoff');
  }, 15_000);
});
