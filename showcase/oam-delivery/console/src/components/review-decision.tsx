'use client';

import type { Review } from '@contract';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { ReasonDialog } from '@/components/reason-dialog';
import { Button } from '@/components/ui/button';
import { review } from '@/server/actions';

export function Decision({ kind, id, name, current }: { kind: 'shops' | 'couriers'; id: string; name: string; current: Review }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex justify-end gap-2">
      {current !== 'approved' && (
        <Button
          variant="leaf"
          size="sm"
          disabled={pending}
          aria-label={`Valider ${name}`}
          onClick={() =>
            start(async () => {
              const outcome = await review(kind, id, 'approved', null);
              if (outcome.ok) toast.success(`${name} est validé.`);
              else toast.error(outcome.message);
            })
          }
        >
          Valider
        </Button>
      )}
      {current !== 'refused' && (
        <ReasonDialog
          trigger={
            <Button variant="outline" size="sm" aria-label={`Refuser ${name}`}>
              {current === 'approved' ? 'Retirer' : 'Refuser'}
            </Button>
          }
          title={`${current === 'approved' ? 'Retirer' : 'Refuser'} ${name}`}
          confirm={current === 'approved' ? 'Retirer' : 'Refuser'}
          done="Décision envoyée."
          run={(reason) => review(kind, id, 'refused', reason)}
        >
          La personne lira cette raison et pourra corriger.
        </ReasonDialog>
      )}
    </div>
  );
}
