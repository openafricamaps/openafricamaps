'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/controls';
import { NoteDialog } from '@/components/note-dialog';
import { closeReport } from '@/server/actions';

export function ReportActions({ id, number }: { id: string; number: number }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const done = (said: string) => {
    toast.success(said);
    router.refresh();
  };
  const keep = () =>
    start(async () => {
      const outcome = await closeReport(id, 'kept', '');
      if (outcome.ok) done(`Annonce ${number} gardée`);
      else toast.error(outcome.message);
    });
  return (
    <div className="flex flex-wrap gap-3">
      <Button onClick={keep} disabled={busy}>
        Garder l’annonce
      </Button>
      <NoteDialog
        trigger="Retirer…"
        look="stop"
        title={`Retirer l’annonce ${number}`}
        label="Ce que l’annonceur lira"
        phrases={['Ce bien est déjà pris, d’après une personne qui s’est déplacée.', 'Le prix demandé au téléphone n’est pas celui de l’annonce.']}
        confirm="Retirer l’annonce"
        least={10}
        disabled={busy}
        onConfirm={(note) => closeReport(id, 'suspended', note)}
        onDone={() => done(`Annonce ${number} retirée`)}
      >
        Les autres signalements sur cette annonce seront classés aussi.
      </NoteDialog>
    </div>
  );
}
