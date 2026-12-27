'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { login } from './actions';

export function LoginForm({ notice }: { notice: string | null }) {
  const [state, submit, busy] = useActionState(login, { error: null, phone: '' });
  const message = state.error ?? notice;
  return (
    <form action={submit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="phone">Numéro de téléphone</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="username"
          defaultValue={state.phone}
          required
          autoFocus
          className="h-12 text-lg"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Mot de passe</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-12 text-lg"
        />
      </div>
      {message && (
        <p role="alert" className={state.error ? 'text-destructive' : 'text-muted-foreground'}>
          {message}
        </p>
      )}
      <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
        {busy ? 'Vérification…' : 'Prendre le poste'}
      </Button>
    </form>
  );
}
