import type { Metadata } from 'next';
import Link from 'next/link';
import { RegisterForm } from './form';

export const metadata: Metadata = { title: 'Ouvrir un compte' };

export default function RegisterPage() {
  return (
    <>
      <h1 className="sign mb-2 text-4xl text-balance">Vendez sans bouger de votre étal</h1>
      <p className="text-muted-foreground mb-8">
        Vous décrivez ensuite votre commerce. L’équipe le vérifie avant qu’il apparaisse aux clients.
      </p>
      <RegisterForm />
      <p className="text-muted-foreground mt-8">
        Déjà un compte ?{' '}
        <Link href="/connexion" className="text-accent-foreground font-semibold underline underline-offset-4">
          Entrer
        </Link>
      </p>
    </>
  );
}
