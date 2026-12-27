'use client';

import { Decide } from '@/components/decide';
import { Button } from '@/components/ui/button';
import { suspendUser } from '@/server/actions';

export function Suspend({ id, name, suspended }: { id: string; name: string; suspended: boolean }) {
  return suspended ? (
    <Decide
      trigger={
        <Button variant="outline" className="h-10">
          Rouvrir
        </Button>
      }
      title={`Rouvrir le compte de ${name} ?`}
      effect="La personne pourra se reconnecter avec son numéro et son mot de passe."
      confirm="Rouvrir"
      done={`Compte de ${name} rouvert.`}
      run={() => suspendUser(id, false)}
    />
  ) : (
    <Decide
      danger
      trigger={
        <Button variant="ghost" className="h-10">
          Fermer
        </Button>
      }
      title={`Fermer le compte de ${name} ?`}
      effect="La personne est déconnectée tout de suite de tous ses appareils. Rien n’est effacé : vous pourrez rouvrir le compte."
      confirm="Fermer le compte"
      done={`Compte de ${name} fermé.`}
      run={() => suspendUser(id, true)}
    />
  );
}
