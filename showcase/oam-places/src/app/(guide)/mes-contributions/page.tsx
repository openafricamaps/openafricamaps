import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { WithdrawButton } from '@/components/contributions/withdraw-button';
import { PlaceLink } from '@/components/site/pending-bar';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { PageBanner } from '@/components/site/page-banner';
import { LinkButton } from '@/components/ui/button-styles';
import { Card } from '@/components/ui/card';
import { CategoryTile } from '@/components/ui/category-tile';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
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
      <main id="contenu">
        <PageBanner
          title="Mes contributions"
          aside={
            rows.length > 0 && (
              <LinkButton href="/ajouter">
                <Plus aria-hidden />
                Ajouter un lieu
              </LinkButton>
            )
          }
        >
          {rows.length > 0 &&
            [
              pending > 0 && `${pending} en attente`,
              accepted > 0 && plural(accepted, 'acceptée'),
              `${plural(rows.length, 'envoi')} en tout`,
            ]
              .filter(Boolean)
              .join(', ')}
        </PageBanner>
        <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-6">
          {rows.length === 0 ? (
            <Empty className="border border-solid bg-card">
              <EmptyHeader>
                <EmptyTitle className="text-base">Vous n’avez encore rien envoyé</EmptyTitle>
                <EmptyDescription>Ajoutez un lieu qui manque, ou ouvrez une fiche pour la corriger.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent className="flex-row flex-wrap justify-center gap-2.5">
                <LinkButton href="/ajouter">Ajouter un lieu</LinkButton>
                <LinkButton href="/carte" look="outline">
                  Chercher une fiche
                </LinkButton>
              </EmptyContent>
            </Empty>
          ) : (
            <ul className="space-y-3">
              {rows.map((row) => (
                <li key={row.id}>
                  <Card className="gap-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                      <div className="flex min-w-0 gap-3.5 max-sm:w-full">
                        <CategoryTile category={row.category} />
                        <div className="min-w-0">
                          <h2 className="font-medium">
                            {row.placeId ? (
                              <PlaceLink href={placePath({ id: row.placeId, name: row.placeName })} className="link">
                                {row.placeName}
                              </PlaceLink>
                            ) : (
                              row.placeName
                            )}
                            {row.isDemo && <InlineDemoTag />}
                          </h2>
                          <p className="text-sm text-muted-foreground">
                            {KIND_NAMES[row.kind]} du {formatDate(row.createdAt, timeZone)}. {describeContribution(row)}.
                          </p>
                        </div>
                      </div>
                      <StatusLabel status={row.status} />
                    </div>
                    {row.reviewNote && (
                      <p className="max-w-[60ch] rounded-md bg-secondary px-4 py-3 text-sm sm:ml-13.5">
                        <span className="font-medium">Réponse de l’équipe : </span>
                        {row.reviewNote}
                      </p>
                    )}
                    {row.status === 'pending' && (
                      <div className="sm:ml-13.5">
                        <WithdrawButton id={row.id} placeName={row.placeName} />
                      </div>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
