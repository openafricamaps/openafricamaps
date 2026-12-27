'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { sendReport } from '@/app/actions/contributions';
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/keyframery/dialog';
import { toast } from '@/components/keyframery/toast';
import { Field, TextArea } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { REPORT_REASONS, type ReportReason } from '@/domain/contribution';

/** « Signaler une erreur » : un motif, un mot facultatif. */
export function ReportDialog({
  placeId,
  placeName,
  signedIn,
  returnTo,
}: {
  placeId: string;
  placeName: string;
  signedIn: boolean;
  returnTo: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<{ message: string; fields?: Record<string, string> } | null>(null);

  if (!signedIn) {
    return (
      <Link href={`/connexion?retour=${encodeURIComponent(returnTo)}`} className="link py-2">
        Se connecter pour signaler une erreur
      </Link>
    );
  }

  const send = async () => {
    const result = await sendReport({ placeId, reason, message });
    if (!result.ok) {
      setProblem(result);
      return;
    }
    setOpen(false);
    setReason(null);
    setMessage('');
    setProblem(null);
    toast('Signalement envoyé', { description: 'Suivez la réponse dans « Mes contributions ».', type: 'success' });
    router.refresh();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="link cursor-pointer py-2">
        Signaler une erreur
      </button>
      <Dialog open={open} onOpenChange={setOpen} presentation="auto">
        <DialogBackdrop />
        <DialogContent className="rounded-lg">
          <DialogTitle className="title text-2xl font-[750]">Qu’est-ce qui ne va pas ?</DialogTitle>
          <DialogDescription className="text-[0.9375rem]">
            À propos de {placeName}. Pour un nom, un numéro ou un horaire, utilisez plutôt « Corriger ».
          </DialogDescription>
          <fieldset className="mt-2">
            <legend className="sr-only">Motif</legend>
            {(Object.entries(REPORT_REASONS) as [ReportReason, string][]).map(([value, name]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-accent has-checked:bg-millet-wash has-checked:font-semibold"
              >
                <input
                  type="radio"
                  name="motif"
                  value={value}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                  className="size-5 accent-primary"
                />
                {name}
              </label>
            ))}
            {problem?.fields?.reason && (
              <p role="alert" className="mt-1 px-2 text-sm font-semibold text-destructive">
                {problem.fields.reason}
              </p>
            )}
          </fieldset>
          <Field
            label="Précisez"
            optional={reason !== 'other'}
            error={problem?.fields?.message}
            className="mt-2"
          >
            {(control) => (
              <TextArea
                {...control}
                rows={3}
                maxLength={600}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            )}
          </Field>
          {problem && !problem.fields && (
            <p role="alert" className="font-semibold text-destructive">
              {problem.message}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2.5">
            <Button look="quiet" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button onClick={send}>Envoyer</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
