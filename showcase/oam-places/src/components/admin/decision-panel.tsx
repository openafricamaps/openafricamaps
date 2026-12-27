'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { acceptContribution, rejectContribution } from '@/app/actions/admin';
import { Field, TextArea } from '@/components/forms/field';
import { toast } from '@/components/keyframery/toast';
import { Button } from '@/components/ui/button';
import type { ContributionKind } from '@/domain/contribution';

/** Refus fréquents : un point de départ, que l'on complète. */
const USUAL_REFUSALS: Record<ContributionKind, string[]> = {
  new_place: ['Ce lieu est déjà dans le guide.', 'Le point est trop loin du lieu décrit.', 'Le nom ne permet pas de reconnaître le lieu.'],
  edit: ['La fiche actuelle est exacte.', 'Cette information n’a pas pu être vérifiée.'],
  report: ['Le lieu existe toujours à cet endroit.', 'Le signalement n’est pas assez précis pour agir.'],
};

/** La réponse à une contribution. Un refus demande un motif, que la personne lira. */
export function DecisionPanel({
  id,
  kind,
  nextHref,
}: {
  id: string;
  kind: ContributionKind;
  /** La contribution suivante, ou la file. */
  nextHref: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const answer = async (send: () => Promise<{ ok: true } | { ok: false; message: string }>, done: string) => {
    setProblem(null);
    const result = await send();
    if (!result.ok) {
      setProblem(result.message);
      return;
    }
    toast(done, { type: 'success' });
    router.push(nextHref);
  };
  const accept = (takeDown?: boolean) => () =>
    answer(() => acceptContribution({ id, note, takeDown }), takeDown ? 'Lieu retiré du guide' : 'Contribution acceptée');

  return (
    <section aria-labelledby="titre-reponse" className="border-t pt-6">
      <h2 id="titre-reponse" className="text-lg font-semibold">
        Votre réponse
      </h2>
      <Field
        label="Mot à la personne"
        help="Obligatoire pour refuser. Elle le lira dans « Mes contributions »."
        error={problem ?? undefined}
        className="mt-4 max-w-xl"
      >
        {(control) => (
          <TextArea {...control} rows={3} maxLength={600} value={note} onChange={(event) => setNote(event.target.value)} />
        )}
      </Field>
      <div className="mt-2.5 flex max-w-xl flex-wrap gap-2">
        {USUAL_REFUSALS[kind].map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => setNote(text)}
            className="min-h-8 cursor-pointer rounded-md bg-secondary px-2.5 py-1 text-left text-sm transition-colors hover:bg-accent"
          >
            {text}
          </button>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2.5">
        {kind === 'report' ? (
          <>
            <Button onClick={accept(true)}>Retirer le lieu du guide</Button>
            <Button look="outline" onClick={accept(false)}>
              Accepter sans retirer
            </Button>
          </>
        ) : (
          <Button onClick={accept()}>{kind === 'new_place' ? 'Ajouter au guide' : 'Appliquer la correction'}</Button>
        )}
        <Button
          look="danger"
          onClick={() => answer(() => rejectContribution({ id, note }), 'Contribution refusée')}
        >
          Refuser
        </Button>
      </div>
    </section>
  );
}
