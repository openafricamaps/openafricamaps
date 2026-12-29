'use client';

import { CircleAlert, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Field, TextInput } from '@/components/forms/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

/** Les refus de Better Auth, dits en français et près du bon champ. */
const PROBLEMS: Record<string, { field?: 'name' | 'email' | 'password'; text: string }> = {
  INVALID_EMAIL_OR_PASSWORD: { text: 'Cette adresse et ce mot de passe ne vont pas ensemble.' },
  INVALID_EMAIL: { field: 'email', text: 'Écrivez une adresse complète, par exemple awa@exemple.ml' },
  USER_ALREADY_EXISTS: { field: 'email', text: 'Cette adresse a déjà un compte. Connectez-vous.' },
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: { field: 'email', text: 'Cette adresse a déjà un compte. Connectez-vous.' },
  PASSWORD_TOO_SHORT: { field: 'password', text: '10 caractères au moins.' },
  PASSWORD_TOO_LONG: { field: 'password', text: '128 caractères au plus.' },
  NAME_TOO_SHORT: { field: 'name', text: 'Donnez un nom d’au moins deux lettres.' },
  ACCOUNT_SUSPENDED: { text: 'Ce compte est suspendu. Il ne peut plus se connecter.' },
};

export function AuthForm({ mode, returnTo }: { mode: 'sign-in' | 'sign-up'; returnTo: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [problem, setProblem] = useState<{ field?: string; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const joining = mode === 'sign-up';

  const send = async () => {
    setProblem(null);
    if (joining && name.trim().length < 2) return setProblem(PROBLEMS.NAME_TOO_SHORT!);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem(PROBLEMS.INVALID_EMAIL!);
    if (joining && password.length < 10) return setProblem(PROBLEMS.PASSWORD_TOO_SHORT!);
    if (!password) return setProblem({ field: 'password', text: 'Écrivez votre mot de passe.' });

    setSending(true);
    try {
      const { error } = joining
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password });
      if (error) {
        setSending(false);
        setProblem(
          PROBLEMS[error.code ?? ''] ?? {
            text:
              error.status === 429
                ? 'Trop d’essais. Attendez une minute.'
                : 'Le guide n’a pas pu répondre. Réessayez dans un moment.',
          },
        );
        return;
      }
      router.replace(returnTo);
      router.refresh();
    } catch {
      setSending(false);
      setProblem({ text: 'Pas de réponse. Vérifiez votre connexion, puis réessayez.' });
    }
  };

  const errorOf = (field: string) => (problem?.field === field ? problem.text : undefined);
  const other = `${joining ? '/connexion' : '/inscription'}?retour=${encodeURIComponent(returnTo)}`;

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {joining && (
        <Field label="Nom" help="L’équipe le verra à côté de vos contributions." error={errorOf('name')}>
          {(control) => (
            <TextInput
              {...control}
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
      )}
      <Field label="Adresse e-mail" error={errorOf('email')}>
        {(control) => (
          <TextInput
            {...control}
            type="email"
            autoComplete="email"
            maxLength={200}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </Field>
      <Field
        label="Mot de passe"
        help={joining ? '10 caractères au moins. Le guide n’envoie pas d’e-mail : gardez-le bien.' : undefined}
        error={errorOf('password')}
      >
        {(control) => (
          <div className="relative">
            <TextInput
              {...control}
              type={visible ? 'text' : 'password'}
              autoComplete={joining ? 'new-password' : 'current-password'}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-12"
            />
            <Button
              look="quiet"
              size="icon"
              aria-pressed={visible}
              aria-label="Montrer le mot de passe"
              onClick={() => setVisible((v) => !v)}
              className="absolute top-0 right-0 text-muted-foreground"
            >
              {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </Button>
          </div>
        )}
      </Field>
      {problem && !problem.field && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{problem.text}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={sending} className="w-full">
        {sending ? 'Un instant…' : joining ? 'Créer mon compte' : 'Se connecter'}
      </Button>
      <p className="text-sm text-muted-foreground">
        {joining ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
        <Link href={other} className="link font-medium text-foreground">
          {joining ? 'Se connecter' : 'En créer un'}
        </Link>
      </p>
    </form>
  );
}
