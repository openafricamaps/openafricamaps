import { redirect } from 'next/navigation';
import { city } from '@/lib/env';
import { safeReturn } from '@/lib/return-to';
import { viewer } from '@/server/session';
import { AuthForm } from './auth-form';
import { Header } from './header';
import { DyeBand } from './mark';

export async function AuthPage({
  mode,
  searchParams,
}: {
  mode: 'sign-in' | 'sign-up';
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const returnTo = safeReturn((await searchParams).retour);
  if (await viewer()) redirect(returnTo);
  const joining = mode === 'sign-up';
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="contenu" className="grid flex-1 lg:grid-cols-[5fr_7fr]">
        <div className="flex flex-col justify-end bg-cover max-lg:hidden">
          <p className="title px-10 pb-12 text-6xl text-millet">
            {city().name}, racontée par ses habitants
          </p>
          <DyeBand />
        </div>
        <div className="mx-auto w-full max-w-md px-4 pt-12 pb-20 sm:px-6 lg:pt-24">
          <h1 className="title text-4xl">{joining ? 'Créer un compte' : 'Se connecter'}</h1>
          <p className="mt-3 text-muted-foreground">
            {joining
              ? 'Un compte sert à ajouter un lieu, à corriger une fiche et à suivre la réponse.'
              : 'Le guide se lit sans compte. Il en faut un pour y contribuer.'}
          </p>
          <AuthForm mode={mode} returnTo={returnTo} />
        </div>
      </main>
    </div>
  );
}
