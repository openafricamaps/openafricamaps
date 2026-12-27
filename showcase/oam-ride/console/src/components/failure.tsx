'use client';

import { Button } from '@/components/ui/button';

export function Failure({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="flex min-h-[60dvh] flex-col items-start justify-center gap-3 p-8">
      <span className="text-foreground/25 checker w-24" />
      <h1 className="text-4xl">Le serveur ne répond pas</h1>
      <p className="text-muted-foreground max-w-prose text-lg">
        La console n’a pas pu lire ses données. Les courses en cours continuent : elles ne dépendent pas de cet écran.
      </p>
      <Button onClick={reset} className="mt-2 h-11 px-5 font-semibold">
        Réessayer
      </Button>
    </div>
  );
}
