'use client';

import { RotateCw } from 'lucide-react';
import { useOnline } from '@/hooks/use-online';
import { Button } from './ui/button';

/** L'écran qui remplace une page en panne. Il ne montre jamais l'erreur technique. */
export function Failure({ retry }: { retry: () => void }) {
  const online = useOnline();
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center">
      <h1 className="sign text-2xl">{online ? 'La page n’a pas pu s’ouvrir' : 'Pas de connexion'}</h1>
      <p className="text-muted-foreground">
        {online
          ? 'Le serveur d’OAM-Delivery n’a pas répondu. Rien n’est perdu : réessayez dans un instant.'
          : 'Le réseau est coupé. Vérifiez la connexion, puis réessayez.'}
      </p>
      <Button onClick={retry}>
        <RotateCw aria-hidden />
        Réessayer
      </Button>
    </div>
  );
}
