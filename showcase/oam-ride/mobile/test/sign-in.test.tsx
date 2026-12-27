import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { LoginScreen } from '@/features/auth/forms';
import { useSession } from '@/state/session';
import { serve, session, show } from './world';

describe('connexion', () => {
  it('ouvre la session', async () => {
    const opened = { ...session('client'), accessToken: 'neuf' };
    const sent = serve({ 'POST /auth/login': { body: opened } });
    await show(<LoginScreen />, null);
    expect(screen.getByTestId('valider')).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Numéro de téléphone'), '70000001');
    await fireEvent.changeText(screen.getByLabelText('Mot de passe'), 'secret-de-test');
    await fireEvent.press(screen.getByTestId('valider'));
    await waitFor(() => expect(useSession.getState().session?.accessToken).toBe('neuf'));
    expect(sent[0]!.body).toEqual({ phone: '70000001', password: 'secret-de-test' });
    expect(router.dismissTo).toHaveBeenCalledWith('/');
  });

  it('montre le refus du serveur, et la coupure', async () => {
    serve({ 'POST /auth/login': { status: 401, body: { code: 'BAD_CREDENTIALS', message: 'Numéro ou mot de passe incorrect.' } } });
    await show(<LoginScreen />, null);
    await fireEvent.changeText(screen.getByLabelText('Numéro de téléphone'), '70000001');
    await fireEvent.changeText(screen.getByLabelText('Mot de passe'), 'faux');
    await fireEvent.press(screen.getByTestId('valider'));
    expect(await screen.findByText('Numéro ou mot de passe incorrect.')).toBeOnTheScreen();
    serve({ 'POST /auth/login': 'offline' });
    await fireEvent.press(screen.getByTestId('valider'));
    expect(await screen.findByText(/Pas de connexion/)).toBeOnTheScreen();
  });
});
