import { MapPin, MessageCircle, PencilLine } from 'lucide-react';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { city } from '@/lib/env';
import { safeReturn } from '@/lib/return-to';
import { viewer } from '@/server/session';
import { AuthForm } from './auth-form';
import { Header } from './header';
import { Weave } from './weave';

const REASONS = [
  { icon: MapPin, text: 'Ajouter un lieu qui manque' },
  { icon: PencilLine, text: 'Corriger une fiche' },
  { icon: MessageCircle, text: 'Lire la réponse de l’équipe' },
];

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
  const { name } = city();
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="contenu" className="flex flex-1 justify-center bg-wash px-4 py-10 sm:py-16">
        <Card className="h-fit w-full max-w-md gap-0 overflow-hidden py-0 md:max-w-4xl md:flex-row">
          <div className="relative overflow-hidden bg-brand p-8 text-white max-md:hidden md:w-[45%] lg:p-10">
            <Weave className="opacity-12" />
            <div className="relative flex h-full flex-col justify-between gap-12">
              <p className="title text-2xl leading-snug">Le guide de {name}, écrit par ceux qui y vivent.</p>
              <ul className="space-y-4">
                {REASONS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15">
                      <Icon aria-hidden className="size-4.5" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex-1 space-y-6 py-7 md:py-10">
            <CardHeader>
              <CardTitle>
                <h1 className="title text-2xl">{joining ? 'Créer un compte' : 'Se connecter'}</h1>
              </CardTitle>
              <CardDescription>
                {joining
                  ? 'Un compte sert à ajouter un lieu, à corriger une fiche et à suivre la réponse.'
                  : 'Le guide se lit sans compte. Il en faut un pour y contribuer.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AuthForm mode={mode} returnTo={returnTo} />
            </CardContent>
          </div>
        </Card>
      </main>
    </div>
  );
}
