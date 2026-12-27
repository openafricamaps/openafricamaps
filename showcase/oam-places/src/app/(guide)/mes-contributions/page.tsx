import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { WithdrawButton } from '@/components/contributions/withdraw-button';
import { PlaceLink } from '@/components/site/pending-bar';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { LinkButton } from '@/components/ui/button-styles';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { StatusLabel } from '@/components/ui/status-label';
import { KIND_NAMES } from '@/domain/contribution';
import { describeContribution } from '@/domain/contribution-text';
import { placePath } from '@/domain/place';
import { city } from '@/lib/env';
import { formatDate, plural } from '@/lib/format';
import { contributionsOf } from '@/server/contributions';
import { requireViewer } from '@/server/session';

export const metadata: Metadata = { title: 'Mes contributions', robots: { index: false } };

export default async function MyContributionsPage() {
  const person = await requireViewer('/mes-contributions');
  const rows = await contributionsOf(person.id);
  const { timeZone } = city();
  const accepted = rows.filter((row) => row.status === 'accepted').length;
  const pending = rows.filter((row) => row.status === 'pending').length;

  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-3xl px-4 pt-10 pb-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="title text-[clamp(2.25rem,5vw,3.5rem)]">Mes contributions</h1>
          {rows.length > 0 && (
            <LinkButton href="/ajouter" look="outline">
              <Plus aria-hidden />
              Ajouter un lieu
            </LinkButton>
          )}
        </div>
        {rows.length === 0 ? (
          <div className="mt-8">
            <p className="max-w-[48ch] text-lg text-muted-foreground">
              Vous n’avez encore rien envoyé. Ajoutez un lieu qui manque, ou ouvrez une fiche pour la corriger.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton href="/ajouter">Ajouter un lieu</LinkButton>
              <LinkButton href="/carte" look="outline">
                Chercher une fiche
              </LinkButton>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-3 text-lg text-muted-foreground">
              {[
                pending > 0 && `${pending} en attente`,
                accepted > 0 && plural(accepted, 'acceptée'),
                `${plural(rows.length, 'envoi')} en tout`,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            <ul className="mt-8 border-t">
              {rows.map((row) => (
                <li key={row.id} className="border-b py-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold">
                        {row.placeId ? (
                          <PlaceLink href={placePath({ id: row.placeId, name: row.placeName })} className="link">
                            {row.placeName}
                          </PlaceLink>
                        ) : (
                          row.placeName
                        )}
                        {row.isDemo && <InlineDemoTag />}
                      </h2>
                      <p className="text-[0.9375rem] text-muted-foreground">
                        {KIND_NAMES[row.kind]} du {formatDate(row.createdAt, timeZone)}. {describeContribution(row)}.
                      </p>
                    </div>
                    <StatusLabel status={row.status} />
                  </div>
                  {row.reviewNote && (
                    <p className="mt-3 max-w-[60ch] rounded-md bg-secondary px-4 py-3 text-[0.9375rem]">
                      <span className="font-semibold">Réponse de l’équipe : </span>
                      {row.reviewNote}
                    </p>
                  )}
                  {row.status === 'pending' && (
                    <div className="mt-3">
                      <WithdrawButton id={row.id} placeName={row.placeName} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
