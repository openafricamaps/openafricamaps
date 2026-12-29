import { MapPinOff } from 'lucide-react';
import type { Metadata } from 'next';
import { Header } from '@/components/site/header';
import { Weave } from '@/components/site/weave';
import { LinkButton } from '@/components/ui/button-styles';
import { IconTile } from '@/components/ui/icon-tile';

export const metadata: Metadata = { title: 'Page introuvable' };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="contenu" className="relative overflow-hidden bg-wash px-4 py-20 sm:py-28">
        <Weave className="text-primary opacity-10 [mask-image:radial-gradient(circle_at_center,transparent_20%,black)]" />
        <div className="relative mx-auto max-w-2xl">
          <IconTile tone="terre" className="size-14 rounded-xl bg-tone text-tone-ink [&_svg]:size-7">
            <MapPinOff />
          </IconTile>
          <h1 className="title mt-6 text-2xl sm:text-3xl">Rien à cette adresse</h1>
          <p className="mt-4 max-w-[48ch] text-muted-foreground">
            La page n’existe pas, ou le lieu a disparu d’OpenStreetMap. Cherchez son nom ci-dessus, ou repartez du
            sommaire.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href="/">Revenir au sommaire</LinkButton>
            <LinkButton href="/carte" look="outline">
              Ouvrir la carte
            </LinkButton>
          </div>
        </div>
      </main>
    </>
  );
}
