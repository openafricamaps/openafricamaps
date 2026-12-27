'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { ReasonDialog } from '@/components/reason-dialog';
import { Button } from '@/components/ui/button';
import { suspendUser } from '@/server/actions';

export function Suspend({ id, name, suspended }: { id: string; name: string; suspended: boolean }) {
  const [pending, start] = useTransition();
  if (suspended) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`Rendre l’accès à ${name}`}
        onClick={() =>
          start(async () => {
            const outcome = await suspendUser(id, false, null);
            if (outcome.ok) toast.success(`${name} a de nouveau accès.`);
            else toast.error(outcome.message);
          })
        }
      >
        Rendre l’accès
      </Button>
    );
  }
  return (
    <ReasonDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Suspendre ${name}`}>
          Suspendre
        </Button>
      }
      title={`Suspendre ${name}`}
      confirm="Suspendre"
      done={`${name} n’a plus accès.`}
      run={(reason) => suspendUser(id, true, reason)}
    >
      Ses appareils sont déconnectés tout de suite. Le journal garde la raison.
    </ReasonDialog>
  );
}
