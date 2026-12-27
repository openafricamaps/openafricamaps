'use client';

import { Button } from '@/components/controls';

export default function Failure({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-md gap-3 px-6 py-24" role="alert">
      <h1 className="text-2xl font-extrabold">La page n’a pas pu s’ouvrir</h1>
      <p className="text-soft">Le serveur d’OAM-Estate ne répond pas, ou a refusé la demande. Aucune décision n’est perdue.</p>
      <Button look="olive" className="mt-2 justify-self-start" onClick={reset}>
        Réessayer
      </Button>
    </main>
  );
}
