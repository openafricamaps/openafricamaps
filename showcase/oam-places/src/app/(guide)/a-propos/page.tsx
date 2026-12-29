import { MapPin, Scale, ShieldCheck, UserCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Panel } from '@/components/place/panel';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { PageBanner } from '@/components/site/page-banner';
import { city } from '@/lib/env';

export const metadata: Metadata = {
  title: 'À propos du guide',
  description: 'D’où viennent les lieux, comment une contribution est relue, et ce que le guide garde de vous.',
  alternates: { canonical: '/a-propos' },
};

export default function AboutPage() {
  const { name } = city();
  return (
    <>
      <Header />
      <main id="contenu">
        <PageBanner title="À propos du guide" width="max-w-5xl">
          D’où viennent les lieux, qui les relit, et ce que le guide sait de vous.
        </PageBanner>
        <div className="mx-auto grid max-w-5xl gap-4 px-4 pt-6 sm:px-6 md:grid-cols-2 [&_p+p]:mt-3">
          <Panel id="sources" title="D’où viennent les lieux" icon={<MapPin />} tone="terre">
            <p>
              Des bénévoles d’
              <a href="https://www.openstreetmap.org" className="link">
                OpenStreetMap
              </a>{' '}
              ont relevé les lieux de {name}. OpenAfricaMaps les sert, avec les quartiers, les Plus Codes et les
              itinéraires. Les habitants ajoutent ici ce qui manque.
            </p>
            <p>
              Peu de fiches ont leurs horaires. Quand ils sont inconnus, le guide l’écrit : cela ne veut pas dire que le
              lieu est fermé.
            </p>
          </Panel>
          <Panel id="relecture" title="Comment une contribution est relue" icon={<UserCheck />} tone="feuille">
            <p>
              Un ajout, une correction ou un signalement attend l’avis d’une personne de l’équipe. Elle accepte, ou elle
              refuse en disant pourquoi. Vous lisez sa réponse dans{' '}
              <Link href="/mes-contributions" className="link">
                Mes contributions
              </Link>
              .
            </p>
            <p>
              Une contribution acceptée paraît dans ce guide. Elle n’est pas encore renvoyée à OpenStreetMap ni à
              OpenAfricaMaps.
            </p>
          </Panel>
          <Panel id="donnees" title="Ce que le guide garde de vous" icon={<ShieldCheck />} tone="nuit">
            <p>
              Votre nom, votre adresse e-mail, votre mot de passe chiffré et vos contributions. Votre position ne sert
              qu’à la recherche ou à l’itinéraire que vous demandez : elle n’est pas enregistrée.
            </p>
            <p>
              Deux témoins de connexion : l’un vous garde connecté, l’autre retient le thème clair ou sombre. Aucun ne
              vous suit.
            </p>
          </Panel>
          <Panel id="licences" title="Licences" icon={<Scale />} tone="lagune">
            <p>
              Données ©{' '}
              <a href="https://www.openstreetmap.org/copyright" className="link">
                les contributeurs d’OpenStreetMap
              </a>
              , licence ODbL. Limites administratives : OCHA, CC BY-IGO. Le code du guide est libre, sous licence Apache
              2.0.
            </p>
          </Panel>
        </div>
      </main>
      <Footer />
    </>
  );
}
