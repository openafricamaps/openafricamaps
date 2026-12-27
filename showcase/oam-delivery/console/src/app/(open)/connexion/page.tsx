import type { Metadata } from 'next';
import Link from 'next/link';
import { one, type Search } from '@/lib/query';
import { LoginForm } from './form';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const expired = one((await searchParams).raison) === 'expiree';
  return (
    <>
      <h1 className="sign mb-8 text-4xl text-balance">Le comptoir est ouvert</h1>
      {expired && (
        <p role="status" className="bg-clay-soft text-clay mb-5 rounded-lg px-4 py-3 font-semibold">
          Votre session a pris fin. Entrez de nouveau.
        </p>
      )}
      <LoginForm />
      <p className="text-muted-foreground mt-8">
        Vous tenez un commerce ?{' '}
        <Link href="/inscription" className="text-accent-foreground font-semibold underline underline-offset-4">
          Ouvrir un compte
        </Link>
      </p>
      <p className="text-muted-foreground mt-2">Clients et livreurs passent par l’application mobile.</p>
    </>
  );
}
