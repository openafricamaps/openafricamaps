import { ArrowLeft, CloudOff, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { DecisionPanel } from '@/components/admin/decision-panel';
import { ReviewMap } from '@/components/admin/review-map';
import { Weave } from '@/components/site/weave';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CategoryTile } from '@/components/ui/category-tile';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { StatusLabel } from '@/components/ui/status-label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { categoryName } from '@/domain/categories';
import {
  FIELD_NAMES,
  KIND_NAMES,
  REPORT_REASONS,
  changedFields,
  type PlaceFieldName,
  type PlaceFields,
} from '@/domain/contribution';
import { describeWeek, parseHours } from '@/domain/opening-hours';
import { distanceBetween, placePath } from '@/domain/place';
import { toneOf } from '@/domain/tones';
import { city } from '@/lib/env';
import { formatDistance, formatMoment, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { findContribution } from '@/server/contributions';
import { mapsConfig } from '@/server/maps';
import { reviewContext } from '@/server/moderation';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Contribution' };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePage('moderate', `/admin/moderation/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const row = await findContribution(id);
  if (!row) notFound();
  const { current, currentState, twins, history, next } = await reviewContext(row);
  const { timeZone } = city();
  const pending = row.status === 'pending';
  // On compare à la fiche du jour ; l'originale sert quand elle est injoignable.
  const before = pending ? (current ?? row.before) : row.before;
  const position = { latitude: row.location.latitude, longitude: row.location.longitude };
  const moved =
    row.kind === 'edit' && before && distanceBetween(before, position) > 2
      ? { latitude: before.latitude, longitude: before.longitude }
      : undefined;

  return (
    <>
      <Link href="/admin/moderation" className="link inline-flex min-h-9 items-center gap-1.5 text-muted-foreground">
        <ArrowLeft aria-hidden className="size-4" />
        File de modération
      </Link>
      <div
        data-tone={toneOf(row.category)}
        className="relative mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 overflow-hidden rounded-xl border border-tone-line bg-tone-wash p-5"
      >
        <Weave className="text-tone opacity-8 [mask-image:linear-gradient(to_left,black,transparent_60%)]" />
        <div className="relative flex min-w-0 items-center gap-4">
          <CategoryTile category={row.category} size="lg" solid />
          <div className="min-w-0">
            <h1 className="title text-2xl [overflow-wrap:anywhere]">{row.placeName}</h1>
            <p className="mt-1.5 text-muted-foreground">
              {KIND_NAMES[row.kind]} de {row.authorName}, {formatMoment(row.createdAt, timeZone)}
              {row.isDemo && <InlineDemoTag />}
            </p>
          </div>
        </div>
        <StatusLabel status={row.status} className="relative bg-card" />
      </div>

      <div className="mt-7 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="space-y-8">
          {row.kind === 'report' ? (
            <section aria-labelledby="titre-motif">
              <h2 id="titre-motif" className="title text-base">
                Motif
              </h2>
              <p className="mt-2">{row.reason && REPORT_REASONS[row.reason]}</p>
            </section>
          ) : (
            row.after && <Comparison before={row.kind === 'edit' ? before : null} after={row.after} />
          )}

          {row.message && (
            <section aria-labelledby="titre-mot">
              <h2 id="titre-mot" className="title text-base">
                Son explication
              </h2>
              <blockquote className="mt-2 max-w-[60ch] rounded-md bg-secondary px-4 py-3">{row.message}</blockquote>
            </section>
          )}

          {currentState === 'hidden' && <p className="font-medium">Ce lieu est déjà retiré du guide.</p>}
          {currentState === 'down' && (
            <Alert>
              <CloudOff aria-hidden />
              <AlertDescription className="text-foreground">
                OpenAfricaMaps ne répond pas : la fiche d’aujourd’hui ne peut pas être comparée.
              </AlertDescription>
            </Alert>
          )}

          {twins.places.length > 0 && (
            <section aria-labelledby="titre-proches">
              <Card className="gap-2 py-4">
                <CardHeader className="px-4">
                  <CardTitle>
                    <h2 id="titre-proches">Peut-être déjà dans le guide</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-1">
                  <ul>
                    {twins.places.map((place) => (
                      <li key={place.id}>
                        <Item asChild size="sm" className="flex-nowrap px-3 py-2">
                          <Link href={placePath(place)} target="_blank">
                            <ItemMedia>
                              <CategoryTile category={place.category} />
                            </ItemMedia>
                            <ItemContent className="gap-0">
                              <ItemTitle>{place.name}</ItemTitle>
                              <ItemDescription>
                                {categoryName(place.category)}, à {formatDistance(place.distanceMeters ?? 0)}
                              </ItemDescription>
                            </ItemContent>
                            <ExternalLink aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                          </Link>
                        </Item>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </section>
          )}

          {pending ? (
            <DecisionPanel
              key={row.id}
              id={row.id}
              kind={row.kind}
              nextHref={next ? `/admin/moderation/${next}` : '/admin/moderation'}
            />
          ) : (
            <section aria-labelledby="titre-decision" className="border-t pt-6">
              <h2 id="titre-decision" className="title text-base">
                Réponse
              </h2>
              <p className="mt-2">
                {row.reviewedAt
                  ? `${row.reviewerName ?? 'Un compte supprimé'}, ${formatMoment(row.reviewedAt, timeZone)}`
                  : 'Retirée par la personne avant toute réponse.'}
              </p>
              {row.reviewNote && (
                <blockquote className="mt-2 max-w-[60ch] rounded-md bg-secondary px-4 py-3">{row.reviewNote}</blockquote>
              )}
            </section>
          )}
        </div>

        <div className="space-y-5 max-lg:row-start-1">
          <ReviewMap
            maps={mapsConfig()}
            point={position}
            name={row.placeName}
            category={row.category}
            before={moved}
            around={twins.places.map((place) => ({ id: place.id, name: place.name, position: place.position, category: place.category }))}
          />
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
            {moved && (
              <>
                <dt className="text-muted-foreground">Déplacement</dt>
                <dd>{formatDistance(distanceBetween(moved, position))}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Quartier</dt>
            <dd>{row.localityName ?? 'Inconnu'}</dd>
            <dt className="text-muted-foreground">{row.authorName}</dt>
            <dd>
              {plural(history.sent, 'envoi')}, {plural(history.accepted, 'accepté')}, {plural(history.rejected, 'refusé')}
            </dd>
            {row.placeId && (
              <>
                <dt className="text-muted-foreground">Fiche</dt>
                <dd>
                  <Link href={placePath({ id: row.placeId, name: row.placeName })} target="_blank" className="link">
                    Ouvrir dans le guide
                  </Link>
                </dd>
              </>
            )}
          </dl>
        </div>
      </div>
    </>
  );
}

const SHOWN: PlaceFieldName[] = ['name', 'category', 'latitude', 'landmark', 'phone', 'website', 'openingHours'];

function show(name: PlaceFieldName, fields: PlaceFields) {
  if (name === 'latitude') return `${fields.latitude.toFixed(5)}, ${fields.longitude.toFixed(5)}`;
  if (name === 'category') return categoryName(fields.category);
  if (name === 'openingHours') {
    const week = parseHours(fields.openingHours);
    if (!week) return fields.openingHours;
    return describeWeek(week).map((line) => (
      <span key={line} className="figures block">
        {line}
      </span>
    ));
  }
  return fields[name];
}

/** Avant et après, côte à côte. Les champs changés d'abord, les autres pour mémoire. */
function Comparison({ before, after }: { before: PlaceFields | null; after: PlaceFields }) {
  const changed = new Set(before ? changedFields(before, after) : SHOWN);
  const rows = [...SHOWN].sort((a, b) => Number(changed.has(b)) - Number(changed.has(a)));
  const nothing = <span className="text-muted-foreground">Rien</span>;
  return (
    <section aria-labelledby="titre-comparaison">
      <h2 id="titre-comparaison" className="title text-base">
        {before ? 'Avant et après' : 'Le lieu proposé'}
      </h2>
      <Card className="mt-3 gap-0 overflow-hidden py-0">
        <Table className="table-fixed [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-top [&_td]:[overflow-wrap:anywhere] [&_td]:whitespace-normal [&_th]:px-4">
          <TableHeader className={cn(!before && 'sr-only')}>
            <TableRow>
              <TableHead scope="col" className="w-28 text-muted-foreground sm:w-36">
                Champ
              </TableHead>
              {before && (
                <TableHead scope="col" className="text-muted-foreground">
                  Avant
                </TableHead>
              )}
              <TableHead scope="col" className="text-muted-foreground">
                Après
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((name) => {
              const isChanged = before !== null && changed.has(name);
              return (
                <TableRow key={name} className={cn(before && !isChanged && 'text-muted-foreground')}>
                  <TableHead scope="row" className="h-auto py-2.5 align-top text-inherit">
                    {FIELD_NAMES[name]}
                    {isChanged && <span className="sr-only"> (changé)</span>}
                  </TableHead>
                  {before && (
                    <TableCell className={cn(isChanged && show(name, before) && 'text-closed line-through decoration-1')}>
                      {show(name, before) || nothing}
                    </TableCell>
                  )}
                  <TableCell className={cn(isChanged && 'bg-accent font-medium text-accent-foreground')}>
                    {show(name, after) || (isChanged ? 'Rien' : nothing)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </section>
  );
}
