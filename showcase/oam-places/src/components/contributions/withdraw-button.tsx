'use client';

import { useState } from 'react';
import { withdrawContribution } from '@/app/actions/contributions';
import { toast } from '@/components/keyframery/toast';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

export function WithdrawButton({ id, placeName }: { id: string; placeName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button look="outline" size="sm" aria-label={`Retirer l’envoi sur ${placeName}`} onClick={() => setOpen(true)}>
        Retirer
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Retirer cet envoi ?"
        description={`L’équipe ne regardera pas votre envoi sur ${placeName}. Vous pourrez en faire un autre.`}
        action="Retirer l’envoi"
        look="danger"
        onConfirm={async () => {
          const result = await withdrawContribution(id);
          setOpen(false);
          if (result.ok) toast('Envoi retiré', { type: 'success' });
          else toast(result.message, { type: 'warning' });
        }}
      />
    </>
  );
}
