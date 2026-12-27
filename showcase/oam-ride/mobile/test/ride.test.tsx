import type { Ride } from '@contract';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { RideSheet } from '@/features/client/ride-sheet';
import { useTrip } from '@/state/trip';
import { driver, MOSQUEE, ride, serve, show } from './world';

const nothing = () => undefined;

describe('course du client', () => {
  const see = (over: Partial<Ride>) => show(<RideSheet ride={ride(over)} onHeight={nothing} />);
  const eta = { 'GET /rides/course-1/eta': { body: { seconds: 180 } } };

  it('montre qui vient, sa plaque et le temps restant', async () => {
    serve(eta);
    await see({ status: 'assigned', driver: driver(), pickupSeconds: 240 });
    expect(screen.getByText('Bakary Traoré')).toBeOnTheScreen();
    expect(screen.getByText('DM 0003 MD')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Dans 3 min')).toBeOnTheScreen();
    expect(screen.queryByText(/Simulation/)).toBeNull();
  });

  it('dit quand le chauffeur est simulé', async () => {
    serve(eta);
    await see({ status: 'arrived', driver: driver({ simulated: true }) });
    expect(screen.getByText('Simulation : ce chauffeur est un programme')).toBeOnTheScreen();
  });

  it('dit quand personne n’est libre, et propose de redemander', async () => {
    serve({});
    await see({ status: 'unserved', asked: 0 });
    expect(screen.getByText('Aucun taxi libre près de vous')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Redemander'));
    expect(useTrip.getState().dropoff).toMatchObject({ latitude: MOSQUEE.latitude });
  });

  it('demande avant d’annuler', async () => {
    const sent = serve({ 'POST /rides/course-1/cancel': { body: ride({ status: 'cancelled', cancelledBy: 'client' }) } });
    await see({ status: 'searching' });
    await fireEvent.press(screen.getByTestId('annuler'));
    expect(sent).toHaveLength(0);
    await fireEvent.press(await screen.findByText('C’est trop long'));
    await waitFor(() => expect(sent).toMatchObject([{ path: '/rides/course-1/cancel', body: { reason: 'C’est trop long' } }]));
  });
});
