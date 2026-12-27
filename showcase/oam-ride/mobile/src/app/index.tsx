import { Notice } from '@/design/feedback';
import { Welcome } from '@/features/auth/welcome';
import { ClientHome } from '@/features/client/home';
import { DriverHome } from '@/features/driver/home';
import { AccountScreen } from '@/features/shared/account';
import { useUser } from '@/state/session';

/** Une seule porte : l'accueil dépend du compte. */
export default function Home() {
  const user = useUser();
  if (!user) return <Welcome />;
  if (user.role === 'client') return <ClientHome key={user.id} />;
  if (user.role === 'driver') return <DriverHome key={user.id} />;
  // L'administration travaille sur la console.
  return (
    <>
      <AccountScreen />
      <Notice>Ce compte est celui du central. Ouvrez la console pour l’utiliser.</Notice>
    </>
  );
}
