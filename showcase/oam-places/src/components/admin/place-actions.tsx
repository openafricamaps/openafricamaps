'use client';

import { useState } from 'react';
import { changePlaceStatus, forgetCorrection } from '@/app/actions/admin';
import { toast } from '@/components/keyframery/toast';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

/** Retirer ou remettre un lieu, et supprimer une correction. */
export function PlaceActions({
  id,
  name,
  hidden,
  corrected,
}: {
  id: string;
  name: string;
  hidden: boolean;
  corrected: boolean;
}) {
  const [asking, setAsking] = useState<'hide' | 'forget' | null>(null);
  const run = async (send: () => ReturnType<typeof changePlaceStatus>, done: string) => {
    const result = await send();
    setAsking(null);
    toast(result.ok ? done : result.message, { type: result.ok ? 'success' : 'warning' });
  };
  return (
    <div className="flex justify-end gap-2">
      {corrected && (
        <Button look="quiet" size="sm" aria-label={`Supprimer la correction de ${name}`} onClick={() => setAsking('forget')}>
          Supprimer la correction
        </Button>
      )}
      {hidden ? (
        <Button
          look="outline"
          size="sm"
          aria-label={`Remettre ${name}`}
          onClick={() => run(() => changePlaceStatus({ id, status: 'published' }), 'Lieu remis dans le guide')}
        >
          Remettre
        </Button>
      ) : (
        <Button look="outline" size="sm" aria-label={`Retirer ${name}`} onClick={() => setAsking('hide')}>
          Retirer
        </Button>
      )}
      <ConfirmDialog
        open={asking === 'hide'}
        onOpenChange={(open) => setAsking(open ? 'hide' : null)}
        title="Retirer ce lieu ?"
        description={`${name} n’apparaîtra plus dans les listes ni sur la carte du guide. Vous pourrez le remettre.`}
        action="Retirer du guide"
        look="danger"
        onConfirm={() => run(() => changePlaceStatus({ id, status: 'hidden' }), 'Lieu retiré du guide')}
      />
      <ConfirmDialog
        open={asking === 'forget'}
        onOpenChange={(open) => setAsking(open ? 'forget' : null)}
        title="Supprimer la correction ?"
        description={`La fiche de ${name} redevient celle d’OpenAfricaMaps.`}
        action="Supprimer la correction"
        look="danger"
        onConfirm={() => run(() => forgetCorrection(id), 'Fiche d’origine rétablie')}
      />
    </div>
  );
}
