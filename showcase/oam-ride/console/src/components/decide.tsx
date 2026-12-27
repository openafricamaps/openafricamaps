'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Outcome } from '@/server/actions';

/** Un geste qui touche quelqu'un : on dit son effet, et on demande la raison s'il en faut une. */
export function Decide({
  trigger,
  title,
  effect,
  confirm,
  reason,
  done,
  danger = false,
  run,
}: {
  trigger: ReactNode;
  title: string;
  effect: string;
  confirm: string;
  /** Présent quand la personne concernée lira la raison. */
  reason?: { label: string; placeholder: string };
  done: string;
  danger?: boolean;
  run: (reason: string) => Promise<Outcome>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const go = () => {
    if (reason && text.trim().length < 3) {
      setError('Écrivez la raison en quelques mots.');
      return;
    }
    start(async () => {
      const outcome = await run(text.trim()).catch(() => ({
        ok: false as const,
        message: 'La console ne répond pas. Vérifiez votre connexion.',
      }));
      if (!outcome.ok) return setError(outcome.message);
      setOpen(false);
      setText('');
      toast(done);
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-2xl">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{effect}</AlertDialogDescription>
        </AlertDialogHeader>
        {reason && (
          <div className="space-y-2">
            <Label htmlFor="reason">{reason.label}</Label>
            <Textarea
              id="reason"
              value={text}
              maxLength={200}
              rows={3}
              placeholder={reason.placeholder}
              onChange={(event) => setText(event.target.value)}
              aria-invalid={error !== null}
              className="text-base"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-destructive font-semibold">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">Revenir</AlertDialogCancel>
          <Button onClick={go} disabled={busy} variant={danger ? 'destructive' : 'default'} className="h-11 font-semibold">
            {busy ? 'Un instant…' : confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
