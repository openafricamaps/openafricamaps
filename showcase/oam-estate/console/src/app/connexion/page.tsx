import type { Metadata } from 'next';
import { Plate } from '@/components/plate';
import { SignIn } from './sign-in';

export const metadata: Metadata = { title: 'Connexion' };

const WHY: Record<string, string> = {
  expiree: 'Votre session est finie. Reconnectez-vous pour reprendre.',
  equipe: 'Ce compte ne fait pas partie de l’équipe de relecture.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ raison?: string }> }) {
  const why = WHY[(await searchParams).raison ?? ''];
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center px-6 py-12">
      <Plate big className="justify-self-start">
        OAM-Estate
      </Plate>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight">La table de relecture</h1>
      <p className="text-soft mt-1">Réservée à l’équipe qui lit les annonces avant leur mise en ligne.</p>
      {why && (
        <p role="status" className="bg-banco-wash mt-5 rounded-md px-3 py-2.5">
          {why}
        </p>
      )}
      <SignIn />
    </main>
  );
}
