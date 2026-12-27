'use client';

import { ReasonDialog } from '@/components/reason-dialog';
import { Button } from '@/components/ui/button';
import { endOrder } from '@/server/actions';

/** Quand rien d'autre ne va : l'équipe arrête la commande, et dit pourquoi. */
export function EndOrder({ order, code, onTheWay }: { order: string; code: string; onTheWay: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {onTheWay && (
        <ReasonDialog
          trigger={<Button variant="outline">Marquer remise</Button>}
          title={`Clore ${code} sans le code`}
          confirm="Marquer remise"
          done={`${code} est marquée remise.`}
          run={(reason) => endOrder(order, 'close', reason)}
        >
          À faire seulement après avoir appelé le client : il confirme avoir reçu sa commande.
        </ReasonDialog>
      )}
      <ReasonDialog
        trigger={<Button variant="outline">Annuler</Button>}
        title={`Annuler ${code}`}
        confirm="Annuler la commande"
        done={`${code} est annulée.`}
        run={(reason) => endOrder(order, 'cancel', reason)}
      >
        Le client, le commerce et le livreur le voient tout de suite, avec cette raison.
      </ReasonDialog>
    </div>
  );
}
