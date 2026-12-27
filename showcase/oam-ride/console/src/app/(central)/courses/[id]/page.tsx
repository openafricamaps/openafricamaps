import type { AdminRide } from '@contract';
import { ArrowLeft, Star } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RideLamp } from '@/components/lamp';
import { Plate } from '@/components/plate';
import { Tag } from '@/components/tag';
import { Ticket } from '@/components/ticket';
import { Button } from '@/components/ui/button';
import { VehicleArt } from '@/components/vehicle-art';
import { clock, distance, duration, isOpen, KIND, longDay, phone, ROLE, STATUS, time } from '@/lib/format';
import { read } from '@/server/api';
import { mapSource } from '@/server/map-source';
import { CancelRide } from './cancel';
import { RideTrack } from './track';

export async function generateMetadata({ params }: PageProps<'/courses/[id]'>): Promise<Metadata> {
  const ride = await read<AdminRide>(`/admin/rides/${encodeURIComponent((await params).id)}`);
  return { title: `Course ${ride.code}` };
}

const OFFER = {
  pending: 'a sa demande',
  accepted: 'a accepté',
  declined: 'a refusé',
  expired: 'n’a pas répondu',
  withdrawn: 'a été prévenu que la course est prise',
} as const;

export default async function RidePage({ params }: PageProps<'/courses/[id]'>) {
  const ride = await read<AdminRide>(`/admin/rides/${encodeURIComponent((await params).id)}`);
  return (
    <div className="grid flex-1 lg:grid-cols-[1fr_24rem] xl:h-dvh xl:grid-cols-[1fr_27rem]">
      <RideTrack ride={ride} source={mapSource()} />

      <div className="bg-card border-l p-5 xl:overflow-y-auto xl:p-6">
        <Button asChild variant="ghost" className="-ml-3 h-10">
          <Link href="/courses">
            <ArrowLeft aria-hidden /> Carnet de courses
          </Link>
        </Button>
        <div className="mt-2 flex items-center justify-between gap-3">
          <h1 className="text-4xl leading-none">Course {ride.code}</h1>
          <RideLamp status={ride.status} />
        </div>
        <p className="text-muted-foreground mt-2 first-letter:uppercase">
          {longDay(ride.requestedAt)} à {time(ride.requestedAt)}, en {KIND[ride.kind].toLowerCase()}{' '}
          {ride.demo && <Tag className="ml-1">Démonstration</Tag>}
        </p>

        <dl className="mt-5 space-y-3">
          <End label="Départ" place={ride.pickup} />
          <End label="Arrivée" place={ride.dropoff} />
        </dl>
        {ride.note && <p className="mt-3">Note du client : « {ride.note} »</p>}
        {ride.cancelReason && (
          <p className="bg-destructive-soft text-destructive mt-4 rounded-md p-3">
            Annulée par {ride.cancelledBy ? ROLE[ride.cancelledBy].toLowerCase() : 'le système'} : {ride.cancelReason}
          </p>
        )}

        <div className="mt-5">
          <Ticket
            fare={ride.fare}
            title={ride.price === null ? 'Prix annoncé' : 'Payé en espèces au chauffeur'}
            note={
              ride.drivenMeters === null
                ? `${distance(ride.distanceMeters)} et ${duration(ride.durationSeconds)} prévus.`
                : `${distance(ride.drivenMeters)} mesurés sur les routes, ${distance(ride.distanceMeters)} prévus.`
            }
          />
        </div>

        <section className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-1" aria-label="Personnes">
          {ride.driver ? (
            <div>
              <h2 className="text-xl">Chauffeur</h2>
              <div className="mt-2 flex items-center gap-4">
                <VehicleArt kind={ride.driver.vehicle.kind} className="w-16" />
                <div className="min-w-0">
                  <Link href={`/chauffeurs/${ride.driver.id}`} className="font-semibold underline underline-offset-4">
                    {ride.driver.name}
                  </Link>
                  <p className="text-muted-foreground text-sm">
                    {ride.driver.vehicle.model}, {ride.driver.vehicle.color.toLowerCase()}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2">
                    <Plate className="h-6 text-sm">{ride.driver.vehicle.plate}</Plate>
                    {ride.driver.simulated && <Tag>Simulation</Tag>}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Aucun chauffeur n’a pris cette course.</p>
          )}
          {ride.client && (
            <div>
              <h2 className="text-xl">Client</h2>
              <p className="mt-1 font-semibold">{ride.client.name}</p>
              {ride.client.phone && <p className="text-muted-foreground">{phone(ride.client.phone)}</p>}
              {ride.rating && (
                <p className="mt-1">
                  <Star className="mr-1 inline size-4 fill-current align-[-2px]" aria-hidden />
                  {ride.rating.stars} sur 5{ride.rating.comment && ` : « ${ride.rating.comment} »`}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="mt-6" aria-labelledby="deroule">
          <h2 id="deroule" className="text-xl">
            Déroulé
          </h2>
          <ol className="mt-3">
            {ride.events.map((event, index) => (
              <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
                {index < ride.events.length - 1 && <span className="bg-border absolute top-3 bottom-[-0.35rem] left-[5px] w-0.5" />}
                <span className="border-foreground bg-taxi relative mt-1.5 size-3 shrink-0 rounded-full border-2" />
                <div className="min-w-0">
                  <p className="font-semibold">
                    <span className="meter mr-2 text-lg">{clock(event.at)}</span>
                    {index === 0 ? 'Commande' : STATUS[event.status]}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {[event.by, event.note].filter(Boolean).join(', ') || 'Le serveur'}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {ride.offers.length > 0 && (
          <section className="mt-6" aria-labelledby="interroges">
            <h2 id="interroges" className="text-xl">
              Chauffeurs interrogés
            </h2>
            <ul className="mt-2 divide-y">
              {ride.offers.map((offer, index) => (
                <li key={index} className="flex justify-between gap-4 py-2">
                  <span>
                    <span className="font-semibold">{offer.driver}</span> {OFFER[offer.status]}
                  </span>
                  <span className="text-muted-foreground shrink-0">à {duration(offer.approachSeconds)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {isOpen(ride.status) && <CancelRide id={ride.id} code={ride.code} />}
      </div>
    </div>
  );
}

function End({ label, place }: { label: string; place: AdminRide['pickup'] }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] gap-x-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>
        <span className="block font-semibold">{place.label}</span>
        <span className="text-muted-foreground block text-sm">
          {[place.landmark, place.plusCode].filter(Boolean).join(' · ')}
        </span>
      </dd>
    </div>
  );
}
