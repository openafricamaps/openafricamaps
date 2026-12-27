'use client';

import { useActionState } from 'react';
import { login } from '@/server/session-actions';
import { Field, Submit } from '../fields';

export function LoginForm() {
  const [state, action] = useActionState(login, { error: null, values: {} });
  return (
    <form action={action} className="grid gap-5">
      <Field label="Numéro de téléphone" name="phone" type="tel" inputMode="tel" autoComplete="username" required defaultValue={state.values.phone} placeholder="76 12 34 56" />
      <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
      {state.error && (
        <p role="alert" className="bg-destructive-soft text-destructive rounded-lg px-4 py-3 font-semibold">
          {state.error}
        </p>
      )}
      <Submit>Entrer</Submit>
    </form>
  );
}
