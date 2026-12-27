'use client';

import type { DriverReview } from '@contract';
import { Decide } from '@/components/decide';
import { Button } from '@/components/ui/button';
import { reviewDriver } from '@/server/actions';

/** Les gestes possibles dépendent de l'état du dossier : l'API les vérifie aussi. */
export function Decisions({ id, name, review }: { id: string; name: string; review: DriverReview }) {
  const approve = (label: string, effect: string, done: string) => (
    <Decide
      trigger={<Button className="h-11 px-5 font-semibold">{label}</Button>}
      title={`${label} ${name} ?`}
      effect={effect}
      confirm={label}
      done={done}
      run={() => reviewDriver(id, 'approved', null)}
    />
  );
  if (review === 'pending') {
    return (
      <div className="flex flex-wrap gap-2">
        {approve('Valider', 'Le chauffeur pourra allumer son lumignon et recevoir des courses.', `${name} peut travailler.`)}
        <Decide
          danger
          trigger={
            <Button variant="outline" className="h-11 px-5 font-semibold">
              Refuser
            </Button>
          }
          title={`Refuser le dossier de ${name} ?`}
          effect="Le chauffeur lira votre raison dans l’application. Vous pourrez encore valider son dossier plus tard."
          reason={{ label: 'Raison, lue par le chauffeur', placeholder: 'Le numéro du permis est illisible' }}
          confirm="Refuser"
          done={`Dossier de ${name} refusé.`}
          run={(reason) => reviewDriver(id, 'rejected', reason)}
        />
      </div>
    );
  }
  if (review === 'approved') {
    return (
      <Decide
        danger
        trigger={
          <Button variant="outline" className="h-11 px-5 font-semibold">
            Suspendre
          </Button>
        }
        title={`Suspendre ${name} ?`}
        effect="Son lumignon s’éteint et il ne reçoit plus de courses. Un client à bord empêche la suspension."
        reason={{ label: 'Raison, lue par le chauffeur', placeholder: 'Assurance expirée' }}
        confirm="Suspendre"
        done={`${name} est suspendu.`}
        run={(reason) => reviewDriver(id, 'suspended', reason)}
      />
    );
  }
  return approve(
    review === 'suspended' ? 'Rétablir' : 'Valider',
    'Le chauffeur pourra de nouveau allumer son lumignon et recevoir des courses.',
    `${name} peut travailler.`,
  );
}
