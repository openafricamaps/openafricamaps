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
import { FieldError, FieldLabel } from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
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
      <Button look="quiet" size="sm" onClick={() => setOpen(true)} className="link px-0 font-normal hover:bg-transparent">
        Signaler une erreur
      </Button>
      <Dialog open={open} onOpenChange={setOpen} presentation="auto">
        <DialogBackdrop />
        <DialogContent className="rounded-lg">
          <DialogTitle className="title text-lg">Qu’est-ce qui ne va pas ?</DialogTitle>
          <DialogDescription className="text-sm">
            À propos de {placeName}. Pour un nom, un numéro ou un horaire, utilisez plutôt « Corriger ».
          </DialogDescription>
          <div className="mt-2">
            <RadioGroup
              aria-label="Motif"
              value={reason ?? ''}
              onValueChange={(value) => setReason(value as ReportReason)}
              className="gap-1"
            >
              {(Object.entries(REPORT_REASONS) as [ReportReason, string][]).map(([value, name]) => (
                <FieldLabel
                  key={value}
                  htmlFor={`motif-${value}`}
                  className="min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 font-normal hover:bg-accent md:min-h-10"
                >
                  <RadioGroupItem id={`motif-${value}`} value={value} />
                  {name}
                </FieldLabel>
              ))}
            </RadioGroup>
            {problem?.fields?.reason && <FieldError className="mt-1 px-2">{problem.fields.reason}</FieldError>}
          </div>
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
            <FieldError>{problem.message}</FieldError>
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
