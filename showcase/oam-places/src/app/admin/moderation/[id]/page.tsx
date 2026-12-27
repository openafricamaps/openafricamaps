import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { DecisionPanel } from '@/components/admin/decision-panel';
import { ReviewMap } from '@/components/admin/review-map';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { StatusLabel } from '@/components/ui/status-label';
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
      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="title text-[2rem]">{row.placeName}</h1>
          <p className="mt-1.5 text-muted-foreground">
            {KIND_NAMES[row.kind]} de {row.authorName}, {formatMoment(row.createdAt, timeZone)}
            {row.isDemo && <InlineDemoTag />}
          </p>
        </div>
        <StatusLabel status={row.status} className="text-base" />
      </div>

      <div className="mt-7 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="space-y-8">
          {row.kind === 'report' ? (
            <section aria-labelledby="titre-motif">
              <h2 id="titre-motif" className="text-lg font-semibold">
                Motif
              </h2>
              <p className="mt-2 text-lg">{row.reason && REPORT_REASONS[row.reason]}</p>
            </section>
          ) : (
            row.after && <Comparison before={row.kind === 'edit' ? before : null} after={row.after} />
          )}

          {row.message && (
            <section aria-labelledby="titre-mot">
              <h2 id="titre-mot" className="text-lg font-semibold">
                Son explication
              </h2>
              <blockquote className="mt-2 max-w-[60ch] rounded-md bg-secondary px-4 py-3">{row.message}</blockquote>
            </section>
          )}

          {currentState === 'hidden' && <p className="font-semibold">Ce lieu est déjà retiré du guide.</p>}
          {currentState === 'down' && (
            <p role="alert" className="rounded-md bg-millet-wash px-4 py-3 font-semibold">
              OpenAfricaMaps ne répond pas : la fiche d’aujourd’hui ne peut pas être comparée.
            </p>
          )}

          {twins.places.length > 0 && (
            <section aria-labelledby="titre-proches" className="rounded-md bg-millet-wash px-4 py-4">
              <h2 id="titre-proches" className="text-lg font-semibold">
                Peut-être déjà dans le guide
              </h2>
              <ul className="mt-1">
                {twins.places.map((place) => (
                  <li key={place.id}>
                    <Link href={placePath(place)} target="_blank" className="link inline-flex min-h-9 items-center gap-1.5">
                      {place.name}, {categoryName(place.category).toLowerCase()}, à{' '}
                      {formatDistance(place.distanceMeters ?? 0)}
                      <ExternalLink aria-hidden className="size-4" />
                    </Link>
                  </li>
                ))}
              </ul>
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
              <h2 id="titre-decision" className="text-lg font-semibold">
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
            before={moved}
            around={twins.places.map((place) => ({ id: place.id, name: place.name, position: place.position }))}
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
      <h2 id="titre-comparaison" className="text-lg font-semibold">
        {before ? 'Avant et après' : 'Le lieu proposé'}
      </h2>
      <table className="mt-3 w-full table-fixed border-collapse text-left">
        <thead className={cn('border-b text-sm text-muted-foreground [&_th]:pb-2 [&_th]:font-semibold', !before && 'sr-only')}>
          <tr>
            <th scope="col" className="w-24 sm:w-32">
              Champ
            </th>
            {before && <th scope="col">Avant</th>}
            <th scope="col">Après</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((name) => {
            const isChanged = before !== null && changed.has(name);
            return (
              <tr
                key={name}
                className={cn(
                  'border-b [&_td]:py-2.5 [&_td]:pr-3 [&_td]:align-top [&_td]:[overflow-wrap:anywhere]',
                  before && !isChanged && 'text-muted-foreground',
                )}
              >
                <th scope="row" className="py-2.5 pr-3 align-top font-semibold">
                  {FIELD_NAMES[name]}
                  {isChanged && <span className="sr-only"> (changé)</span>}
                </th>
                {before && (
                  <td className={cn(isChanged && show(name, before) && 'text-closed line-through decoration-1')}>
                    {show(name, before) || nothing}
                  </td>
                )}
                <td>
                  {isChanged ? (
                    <span className="block rounded-sm bg-millet-wash px-2 py-0.5 font-semibold">
                      {show(name, after) || 'Rien'}
                    </span>
                  ) : (
                    (show(name, after) || nothing)
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
