'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Outcome } from '@/server/actions';

/** Une décision qui touche quelqu'un s'explique par écrit. Le journal garde la phrase. */
export function ReasonDialog({
  trigger,
  title,
  children,
  label = 'Raison',
  confirm,
  done,
  run,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode;
  label?: string;
  confirm: string;
  done: string;
  run: (reason: string) => Promise<Outcome<unknown>>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="sign text-xl">{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const reason = String(new FormData(event.currentTarget).get('reason')).trim();
            start(async () => {
              const outcome = await run(reason);
              if (!outcome.ok) return setError(outcome.message);
              setError(null);
              setOpen(false);
              toast.success(done);
            });
          }}
        >
          <Label htmlFor="reason">{label}</Label>
          <Textarea id="reason" name="reason" required minLength={3} maxLength={200} rows={3} aria-invalid={!!error} />
          {error && (
            <p role="alert" className="text-destructive font-semibold">
              {error}
            </p>
          )}
          <Button type="submit" variant="destructive" size="lg" disabled={pending} className="justify-self-end">
            {confirm}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
