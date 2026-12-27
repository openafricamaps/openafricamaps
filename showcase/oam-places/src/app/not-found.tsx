import type { Metadata } from 'next';
import { Header } from '@/components/site/header';
import { LinkButton } from '@/components/ui/button-styles';

export const metadata: Metadata = { title: 'Page introuvable' };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <h1 className="title text-[clamp(2.5rem,7vw,4.5rem)]">Rien à cette adresse</h1>
        <p className="mt-4 max-w-[48ch] text-lg text-muted-foreground">
          La page n’existe pas, ou le lieu a disparu d’OpenStreetMap. Cherchez son nom ci-dessus, ou repartez du
          sommaire.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <LinkButton href="/">Revenir au sommaire</LinkButton>
          <LinkButton href="/carte" look="outline">
            Ouvrir la carte
          </LinkButton>
        </div>
      </main>
    </>
  );
}
