'use client';

import { Dialog } from 'radix-ui';
import { useId, useState, useTransition, type ReactNode } from 'react';
import type { Outcome } from '@/lib/types';
import { Button, button, Textarea } from './controls';

/** Une décision qui se motive : des phrases toutes prêtes, puis la sienne. */
export function NoteDialog({
  trigger,
  look = 'line',
  title,
  children,
  label,
  phrases = [],
  confirm,
  least,
  onConfirm,
  onDone,
  disabled,
}: {
  trigger: ReactNode;
  look?: 'line' | 'stop' | 'bare';
  title: string;
  children: ReactNode;
  label: string;
  phrases?: string[];
  confirm: string;
  /** Nombre de lettres sans lequel le serveur refuse. 0 : la note est facultative. */
  least: number;
  onConfirm: (note: string) => Promise<Outcome>;
  onDone: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, start] = useTransition();
  const id = useId();

  const send = () => {
    if (note.trim().length < least) return setError(`Écrivez au moins ${least} lettres : la personne lira cette phrase.`);
    start(async () => {
      const outcome = await onConfirm(note.trim());
      if (!outcome.ok) return setError(outcome.message);
      setOpen(false);
      setNote('');
      onDone();
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (busy ? null : (setOpen(next), setError('')))}>
      <Dialog.Trigger className={button(look)} disabled={disabled}>
        {trigger}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="bg-surface fixed top-1/2 left-1/2 z-50 max-h-[92dvh] w-[min(34rem,calc(100vw-2rem))] -translate-1/2 overflow-y-auto rounded-lg p-6">
          <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
          <Dialog.Description asChild>
            <div className="text-soft mt-1">{children}</div>
          </Dialog.Description>
          {phrases.length > 0 && (
            <ul className="mt-4 grid gap-2">
              {phrases.map((phrase) => (
                <li key={phrase}>
                  <button
                    type="button"
                    aria-pressed={note === phrase}
                    onClick={() => (setNote(phrase), setError(''))}
                    className="border-line hover:bg-sunk aria-pressed:border-olive aria-pressed:bg-olive-wash min-h-11 w-full rounded-md border px-3 py-2 text-left"
                  >
                    {phrase}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label htmlFor={id} className="mt-4 mb-1.5 block font-semibold">
            {label}
          </label>
          <Textarea
            id={id}
            value={note}
            maxLength={500}
            onChange={(event) => (setNote(event.target.value), setError(''))}
            aria-invalid={error !== ''}
            aria-describedby={`${id}-error`}
          />
          <p id={`${id}-error`} role="alert" className="text-stop mt-1 min-h-6">
            {error}
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-3">
            <Dialog.Close className={button('bare')} disabled={busy}>
              Annuler
            </Dialog.Close>
            <Button look="stop" onClick={send} disabled={busy}>
              {busy ? 'Envoi…' : confirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
