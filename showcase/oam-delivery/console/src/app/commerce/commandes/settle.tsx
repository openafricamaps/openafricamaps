'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { settleOrder } from '@/server/actions';

export function Settle({ order, code }: { order: string; code: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      aria-label={`Argent de ${code} reçu`}
      onClick={() =>
        start(async () => {
          const outcome = await settleOrder(order);
          if (outcome.ok) toast.success(`Argent de ${code} reçu.`);
          else toast.error(outcome.message);
        })
      }
    >
      Reçu
    </Button>
  );
}
