'use client';

import { useActionState } from 'react';
import { register } from '@/server/session-actions';
import { Field, Submit } from '../fields';

export function RegisterForm() {
  const [state, action] = useActionState(register, { error: null, values: {} });
  const errorOf = (field: string) => (state.field === field ? (state.error ?? undefined) : undefined);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Votre nom" name="name" autoComplete="name" required minLength={2} maxLength={60} defaultValue={state.values.name} error={errorOf('name')} />
      <Field label="Numéro de téléphone" name="phone" type="tel" inputMode="tel" autoComplete="username" required defaultValue={state.values.phone} hint="Il sert à vous connecter, et aux livreurs à vous joindre." error={errorOf('phone')} />
      <Field label="Mot de passe" name="password" type="password" autoComplete="new-password" required minLength={8} hint="Huit caractères au moins." error={errorOf('password')} />
      {state.error && !['name', 'phone', 'password'].includes(state.field ?? '') && (
        <p role="alert" className="bg-destructive-soft text-destructive rounded-lg px-4 py-3 font-semibold">
          {state.error}
        </p>
      )}
      <Submit>Créer le compte</Submit>
    </form>
  );
}
