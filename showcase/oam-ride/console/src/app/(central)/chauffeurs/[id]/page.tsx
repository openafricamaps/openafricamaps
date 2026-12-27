import type { AdminDriver, AdminRideRow, Page } from '@contract';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Lamp, RideLamp } from '@/components/lamp';
import { Plate } from '@/components/plate';
import { Tag } from '@/components/tag';
import { Button } from '@/components/ui/button';
import { VehicleArt } from '@/components/vehicle-art';
import { count, francs, KIND, phone, REVIEW, shortDate, time } from '@/lib/format';
import { read } from '@/server/api';
import { Decisions } from '../decisions';

const driverOf = async (params: Promise<{ id: string }>) =>
  read<AdminDriver>(`/admin/drivers/${encodeURIComponent((await params).id)}`);

export async function generateMetadata({ params }: PageProps<'/chauffeurs/[id]'>): Promise<Metadata> {
  return { title: (await driverOf(params)).name };
}

/** La fiche : la carte professionnelle du chauffeur, puis ses dernières courses. */
export default async function DriverPage({ params }: PageProps<'/chauffeurs/[id]'>) {
  const driver = await driverOf(params);
  const recent = await read<Page<AdminRideRow>>('/admin/rides', { q: driver.name });
  const rides = recent.items.filter((ride) => ride.driver === driver.name).slice(0, 8);
  const { vehicle } = driver;

  return (
    <div className="max-w-5xl p-5 lg:p-8">
      <Button asChild variant="ghost" className="mb-3 -ml-3 h-10">
        <Link href="/chauffeurs">
          <ArrowLeft aria-hidden /> Chauffeurs
        </Link>
      </Button>

      <article className="bg-card overflow-hidden rounded-lg border">
        <div className="bg-board text-board-foreground">
          <div className="text-taxi checker" />
          <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-6">
            <div>
              <h1 className="text-5xl leading-none">{driver.name}</h1>
              <p className="text-board-muted mt-2 text-lg">{phone(driver.phone)}</p>
            </div>
            <Plate className="h-11 px-3 text-2xl">{vehicle.plate}</Plate>
          </div>
        </div>
        <div className="grid gap-6 p-6 md:grid-cols-[auto_1fr]">
          <VehicleArt kind={vehicle.kind} className="w-36" />
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
            <Fact label="Dossier">
              <span className="flex flex-wrap items-center gap-2">
                {driver.review === 'approved' ? (
                  <Lamp state={driver.online ? 'on' : 'off'}>{driver.online ? 'Allumé' : 'Éteint'}</Lamp>
                ) : (
                  <Lamp state={driver.review === 'pending' ? 'calling' : 'out'}>{REVIEW[driver.review]}</Lamp>
                )}
                {driver.simulated ? <Tag>Simulation</Tag> : driver.demo && <Tag>Démo</Tag>}
              </span>
            </Fact>
            <Fact label="Véhicule">
              {KIND[vehicle.kind]}, {vehicle.model}, {vehicle.color.toLowerCase()}
            </Fact>
            <Fact label="Permis">{driver.licence}</Fact>
            <Fact label="Courses terminées">
              <span className="meter text-2xl">{count(driver.rides)}</span>
            </Fact>
            <Fact label="Gagné en espèces">
              <span className="meter text-2xl">{francs(driver.earned)}</span>
            </Fact>
            <Fact label="Note des clients">
              {driver.rating === null ? (
                'Pas encore'
              ) : (
                <>
                  <span className="meter text-2xl">{driver.rating.toLocaleString('fr-FR', { minimumFractionDigits: 1 })}</span>{' '}
                  <span className="text-muted-foreground text-sm">sur 5, {count(driver.ratingCount)} avis</span>
                </>
              )}
            </Fact>
          </dl>
        </div>
        {driver.reviewNote && driver.review !== 'approved' && (
          <p className="bg-destructive-soft text-destructive border-t px-6 py-3">Raison donnée au chauffeur : {driver.reviewNote}</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4">
          <Decisions id={driver.id} name={driver.name} review={driver.review} />
          <p className="text-muted-foreground text-sm">Inscrit le {shortDate(driver.createdAt)}</p>
        </div>
      </article>

      <section className="mt-8" aria-labelledby="dernieres">
        <h2 id="dernieres" className="text-2xl">
          Dernières courses
        </h2>
        {rides.length === 0 ? (
          <p className="text-muted-foreground mt-2">Aucune course pour le moment.</p>
        ) : (
          <ul className="mt-2 divide-y border-y">
            {rides.map((ride) => (
              <li key={ride.id}>
                <Link
                  href={`/courses/${ride.id}`}
                  className="hover:bg-card grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-2 py-3 sm:grid-cols-[9rem_1fr_auto_6rem]"
                >
                  <span className="text-muted-foreground">
                    {shortDate(ride.requestedAt)}, {time(ride.requestedAt)}
                  </span>
                  <span className="font-semibold">
                    {ride.from} <span className="text-muted-foreground">vers</span> {ride.to}
                  </span>
                  <RideLamp status={ride.status} />
                  <span className="meter text-right text-lg">{ride.status === 'completed' ? francs(ride.amount) : '–'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="mt-1 font-semibold">{children}</dd>
    </div>
  );
}
