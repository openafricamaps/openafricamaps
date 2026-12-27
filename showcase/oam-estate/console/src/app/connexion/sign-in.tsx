'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { Button, Input } from '@/components/controls';
import { phone as shown } from '@/lib/format';
import { askCode, signIn } from '@/server/actions';

export function SignIn() {
  const [sent, setSent] = useState<{ phone: string; screenCode?: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, start] = useTransition();

  const ask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('phone'));
    start(async () => {
      const outcome = await askCode(typed);
      setError(outcome.ok ? '' : outcome.message);
      if (outcome.ok) setSent({ phone: outcome.phone!, screenCode: outcome.screenCode });
    });
  };
  const enter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code'));
    start(async () => {
      const outcome = await signIn(sent!.phone, code);
      if (!outcome.ok) setError(outcome.message);
    });
  };

  const problem = (
    <p id="erreur" role="alert" className="text-stop min-h-6">
      {error}
    </p>
  );
  if (!sent) {
    return (
      <form onSubmit={ask} className="mt-7 grid gap-2">
        <label htmlFor="phone" className="font-semibold">
          Votre numéro de téléphone
        </label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="70 00 00 00" aria-describedby="erreur" aria-invalid={error !== ''} />
        {problem}
        <Button type="submit" look="olive" disabled={busy}>
          {busy ? 'Envoi…' : 'Recevoir un code'}
        </Button>
      </form>
    );
  }
  return (
    <form onSubmit={enter} className="mt-7 grid gap-2">
      <label htmlFor="code" className="font-semibold">
        Le code envoyé au {shown(sent.phone)}
      </label>
      {sent.screenCode && (
        <p className="bg-olive-wash rounded-md px-3 py-2.5">
          Ce serveur n’envoie pas de SMS. Votre code : <strong className="text-lg">{sent.screenCode}</strong>
        </p>
      )}
      <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus className="text-xl font-bold tracking-[0.3em]" aria-describedby="erreur" aria-invalid={error !== ''} />
      {problem}
      <Button type="submit" look="olive" disabled={busy}>
        {busy ? 'Vérification…' : 'Entrer'}
      </Button>
      <Button look="bare" onClick={() => (setSent(null), setError(''))} disabled={busy}>
        Changer de numéro
      </Button>
    </form>
  );
}
