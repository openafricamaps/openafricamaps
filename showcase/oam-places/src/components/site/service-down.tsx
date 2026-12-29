'use client';

import { RotateCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/button-styles';

/** Une page qui ne peut rien montrer sans OpenAfricaMaps. */
export function ServiceDown({ what }: { what: string }) {
  const router = useRouter();
  const [pending, retry] = useTransition();
  return (
    <main id="contenu" className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="title text-2xl sm:text-3xl">Le service de cartes ne répond pas</h1>
      <p className="mt-4 max-w-[52ch] text-muted-foreground">{what}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button disabled={pending} onClick={() => retry(() => router.refresh())}>
          <RotateCw aria-hidden />
          {pending ? 'Nouvel essai…' : 'Réessayer'}
        </Button>
        <LinkButton href="/" look="outline">
          Revenir au sommaire
        </LinkButton>
      </div>
    </main>
  );
}
