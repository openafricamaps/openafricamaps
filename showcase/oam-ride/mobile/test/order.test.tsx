import type { Quote } from '@contract';
import { useQuery } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { OrderSheet } from '@/features/client/order-sheet';
import { api } from '@/state/session';
import { useTrip } from '@/state/trip';
import { MISSIRA, MOSQUEE, quote, ride, serve, show } from './world';

const nothing = () => undefined;

describe('commande', () => {
  function Order() {
    const asked = useQuery({ queryKey: ['quote'], queryFn: () => api.post<Quote>('/quotes', {}), retry: false });
    const kind = useTrip((trip) => trip.kind);
    return <OrderSheet quote={asked} option={asked.data?.options.find((choice) => choice.kind === kind)} onHeight={nothing} />;
  }
  beforeEach(() => {
    useTrip.setState({ pickup: MISSIRA, dropoff: MOSQUEE, kind: 'moto' });
  });

  it('montre le prix du serveur, change de véhicule et commande par le devis, sans montant', async () => {
    const sent = serve({ 'POST /quotes': { body: quote() }, 'POST /rides': { body: ride() } });
    await show(<Order />);
    expect(await screen.findByText(/jamais plus de 650/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('choix-car'));
    expect(screen.getByText(/jamais plus de 1\s400/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('commander'));
    await waitFor(() => expect(sent.at(-1)!.path).toBe('/rides'));
    expect(sent.at(-1)!.body).toEqual({ quoteId: 'devis-taxi', note: null });
  });

  it('dit quand le service de cartes ne répond pas, et permet de réessayer', async () => {
    serve({ 'POST /quotes': { status: 503, body: { code: 'OAM_UNAVAILABLE', message: 'Le service de cartes ne répond pas.' } } });
    await show(<Order />);
    expect(await screen.findByText('Le service de cartes ne répond pas.')).toBeOnTheScreen();
    serve({ 'POST /quotes': { body: quote() } });
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByTestId('commander')).toBeOnTheScreen();
  });

  it('redemande un prix quand le devis a expiré', async () => {
    const sent = serve({
      'POST /quotes': { body: quote() },
      'POST /rides': { status: 409, body: { code: 'QUOTE_EXPIRED', message: 'Ce prix a expiré.' } },
    });
    await show(<Order />);
    await fireEvent.press(await screen.findByTestId('commander'));
    expect(await screen.findByText(/En voici un nouveau/)).toBeOnTheScreen();
    await waitFor(() => expect(sent.filter(({ path }) => path === '/quotes')).toHaveLength(2));
  });
});
