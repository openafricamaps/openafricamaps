import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { OfferSheet } from '@/features/driver/offer-sheet';
import { offer, ride, serve, show } from './world';

const nothing = () => undefined;

describe('demande au chauffeur', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('accepte dans le délai', async () => {
    const sent = serve({ 'POST /driver/offers/demande-1/accept': { body: ride({ status: 'assigned' }) } });
    await show(<OfferSheet offer={offer()} onHeight={nothing} />, 'driver');
    expect(screen.getByText('Client à 3 min')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('accepter'));
    await waitFor(() => expect(sent[0]!.path).toBe('/driver/offers/demande-1/accept'));
  });

  it('se ferme quand le délai est passé', async () => {
    serve({});
    await show(<OfferSheet offer={offer()} onHeight={nothing} />, 'driver');
    await act(async () => jest.advanceTimersByTimeAsync(20_500));
    expect(screen.getByText('Trop tard')).toBeOnTheScreen();
    expect(screen.getByTestId('accepter')).toBeDisabled();
  });

  it('explique qu’un autre a été plus rapide', async () => {
    serve({ 'POST /driver/offers/demande-1/accept': { status: 409, body: { code: 'OFFER_CLOSED', message: 'Un autre chauffeur a pris cette course.' } } });
    await show(<OfferSheet offer={offer()} onHeight={nothing} />, 'driver');
    await fireEvent.press(screen.getByTestId('accepter'));
    expect(await screen.findByText('Un autre chauffeur a pris cette course.')).toBeOnTheScreen();
  });
});
