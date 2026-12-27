'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import type { Status } from '@/lib/types';
import { decide } from '@/server/actions';
import { Button } from './controls';
import { NoteDialog } from './note-dialog';

const REFUSALS = [
  'Les photos ne montrent pas le bien. Ajoutez-en deux ou trois, prises sur place.',
  'Le prix et la surface ne vont pas ensemble. Vérifiez-les, puis renvoyez l’annonce.',
  'Ce bien est déjà en ligne dans une autre annonce. Gardez-en une seule.',
  'Retirez le numéro de téléphone du texte : le bouton « Appeler » suffit.',
];
const WITHDRAWALS = [
  'Ce bien est déjà pris, d’après plusieurs personnes. Marquez-le « Conclu » ou écrivez-nous.',
  'Le prix demandé au téléphone n’est pas celui de l’annonce.',
];

/** Publier, refuser ou retirer, puis passer au dossier suivant. */
export function Decision({ id, number, status, after }: { id: string; number: number; status: Status; after?: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState('');
  const next = (said: string) => {
    toast.success(said);
    start(() => {
      if (after) router.push(after);
      router.refresh();
    });
  };
  const publish = () =>
    start(async () => {
      setError('');
      const outcome = await decide(id, 'publish', '');
      if (outcome.ok) next(`Annonce ${number} en ligne`);
      else setError(outcome.message);
    });

  const canPublish = ['pending', 'suspended', 'rejected'].includes(status);
  const canWithdraw = ['published', 'paused'].includes(status);
  if (!canPublish && !canWithdraw) return null;
  return (
    <div className="bg-surface border-line sticky bottom-0 z-10 -mx-4 border-t px-4 py-3 sm:mx-0 sm:rounded-t-lg sm:border-x">
      {error && (
        <p role="alert" className="text-stop mb-2 font-semibold">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {status === 'pending' && (
          <NoteDialog
            trigger="Refuser…"
            title={`Refuser l’annonce ${number}`}
            label="Ce que l’annonceur lira"
            phrases={REFUSALS}
            confirm="Refuser l’annonce"
            least={10}
            disabled={busy}
            onConfirm={(note) => decide(id, 'reject', note)}
            onDone={() => next(`Annonce ${number} refusée`)}
          >
            Elle revient à l’annonceur, qui peut la corriger et la renvoyer.
          </NoteDialog>
        )}
        {canWithdraw && (
          <NoteDialog
            trigger="Retirer de la recherche…"
            look="stop"
            title={`Retirer l’annonce ${number}`}
            label="Ce que l’annonceur lira"
            phrases={WITHDRAWALS}
            confirm="Retirer l’annonce"
            least={10}
            disabled={busy}
            onConfirm={(note) => decide(id, 'suspend', note)}
            onDone={() => next(`Annonce ${number} retirée`)}
          >
            Plus personne ne la trouve. Vous pourrez la remettre en ligne.
          </NoteDialog>
        )}
        {canPublish && (
          <Button look="olive" onClick={publish} disabled={busy} className="min-w-36">
            {status === 'pending' ? 'Publier' : 'Remettre en ligne'}
          </Button>
        )}
      </div>
    </div>
  );
}
