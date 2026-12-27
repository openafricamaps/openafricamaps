import type { Metadata } from 'next';
import Link from 'next/link';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { city } from '@/lib/env';

export const metadata: Metadata = {
  title: 'À propos du guide',
  description: 'D’où viennent les lieux, comment une contribution est relue, et ce que le guide garde de vous.',
  alternates: { canonical: '/a-propos' },
};

const heading = 'title text-2xl sm:text-3xl';

export default function AboutPage() {
  const { name } = city();
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-3xl px-4 pt-10 text-lg sm:px-6">
        <h1 className="title text-[clamp(2.25rem,5vw,3.75rem)]">À propos du guide</h1>
        <div className="mt-10 space-y-12 [&_p]:mt-4 [&_p]:max-w-[60ch]">
          <section>
            <h2 className={heading}>D’où viennent les lieux</h2>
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
          </section>
          <section>
            <h2 className={heading}>Comment une contribution est relue</h2>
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
          </section>
          <section>
            <h2 className={heading}>Ce que le guide garde de vous</h2>
            <p>
              Votre nom, votre adresse e-mail, votre mot de passe chiffré et vos contributions. Votre position ne sert
              qu’à la recherche ou à l’itinéraire que vous demandez : elle n’est pas enregistrée.
            </p>
            <p>
              Deux témoins de connexion : l’un vous garde connecté, l’autre retient le thème clair ou sombre. Aucun ne
              vous suit.
            </p>
          </section>
          <section>
            <h2 className={heading}>Licences</h2>
            <p>
              Données ©{' '}
              <a href="https://www.openstreetmap.org/copyright" className="link">
                les contributeurs d’OpenStreetMap
              </a>
              , licence ODbL. Limites administratives : OCHA, CC BY-IGO. Le code du guide est libre, sous licence Apache
              2.0.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
