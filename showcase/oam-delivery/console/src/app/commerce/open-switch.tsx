'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { pauseShop } from '@/server/actions';

/** Ouvert ou en pause, d'un geste. Les horaires, eux, sont dans l'établissement. */
export function OpenSwitch({ open, paused, opensAt, closesAt }: { open: boolean; paused: boolean; opensAt: string | null; closesAt: string | null }) {
  const [pending, start] = useTransition();
  const text = paused ? 'En pause' : open ? (closesAt ? `Ouvert jusqu’à ${closesAt}` : 'Ouvert') : `Fermé${opensAt ? `, ouvre ${opensAt}` : ''}`;
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] font-semibold">
      <span className="max-sm:sr-only">{text}</span>
      <Switch
        checked={!paused}
        disabled={pending}
        aria-label="Recevoir des commandes"
        onCheckedChange={(on) =>
          start(async () => {
            const outcome = await pauseShop(!on);
            if (!outcome.ok) toast.error(outcome.message);
            else toast.success(on ? 'Le commerce reçoit des commandes.' : 'En pause : plus aucune commande n’arrive.');
          })
        }
      />
    </label>
  );
}
