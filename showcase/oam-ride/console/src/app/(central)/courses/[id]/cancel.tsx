'use client';

import { Decide } from '@/components/decide';
import { Button } from '@/components/ui/button';
import { cancelRide } from '@/server/actions';

export function CancelRide({ id, code }: { id: string; code: string }) {
  return (
    <div className="mt-8 border-t pt-5">
      <Decide
        danger
        trigger={
          <Button variant="outline" className="h-11 w-full font-semibold">
            Annuler cette course
          </Button>
        }
        title={`Annuler la course ${code} ?`}
        effect="Le client et le chauffeur sont prévenus tout de suite. La course ne peut pas être reprise."
        reason={{ label: 'Raison, lue par le client et le chauffeur', placeholder: 'Le véhicule est en panne' }}
        confirm="Annuler la course"
        done={`Course ${code} annulée.`}
        run={(reason) => cancelRide(id, reason)}
      />
    </div>
  );
}
