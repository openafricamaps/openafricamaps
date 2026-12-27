import Link from 'next/link';
import { button } from '@/components/controls';

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 px-6">
      <h1 className="text-2xl font-extrabold">Rien à cette adresse</h1>
      <p className="text-soft">L’annonce ou la personne a peut-être été effacée.</p>
      <Link href="/relecture" className={button('olive', 'mt-2 justify-self-start')}>
        Retour à la relecture
      </Link>
    </main>
  );
}
