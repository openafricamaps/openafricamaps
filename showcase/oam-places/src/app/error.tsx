'use client';

import { RotateCw } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/button-styles';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main id="contenu" className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
      <h1 className="title text-[clamp(2.25rem,6vw,3.75rem)]">Cette page n’a pas pu s’afficher</h1>
      <p className="mt-4 max-w-[48ch] text-lg text-muted-foreground">
        L’erreur vient du guide, pas de vous. Un nouvel essai suffit souvent.
        {error.digest && (
          <>
            {' '}
            Référence : <span className="figures">{error.digest}</span>
          </>
        )}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button onClick={reset}>
          <RotateCw aria-hidden />
          Réessayer
        </Button>
        <LinkButton href="/" look="outline">
          Revenir au sommaire
        </LinkButton>
      </div>
    </main>
  );
}
