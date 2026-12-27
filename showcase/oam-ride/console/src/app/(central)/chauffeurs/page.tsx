import type { AdminDriver } from '@contract';
import { Star } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/empty';
import { Choice, SearchBox } from '@/components/filters';
import { Lamp } from '@/components/lamp';
import { PageHead } from '@/components/page-head';
import { Plate } from '@/components/plate';
import { Tag } from '@/components/tag';
import { VehicleArt } from '@/components/vehicle-art';
import { count, francs, KIND, phone, plural, REVIEW, shortDate } from '@/lib/format';
import { among, one } from '@/lib/query';
import { read } from '@/server/api';
import { Decisions } from './decisions';

export const metadata: Metadata = { title: 'Chauffeurs' };

const REVIEWS = ['pending', 'approved', 'suspended', 'rejected'] as const;

/** Les dossiers à valider d'abord, ouverts : c'est le travail du jour. */
export default async function DriversPage({ searchParams }: PageProps<'/chauffeurs'>) {
  const params = await searchParams;
  const q = one(params.q);
  const review = among(params.review, REVIEWS);
  const drivers = await read<AdminDriver[]>('/admin/drivers', { q, review });
  const waiting = drivers.filter((driver) => driver.review === 'pending');
  const others = drivers.filter((driver) => driver.review !== 'pending');

  return (
    <div className="p-5 lg:p-8">
      <PageHead title="Chauffeurs" lead={plural(drivers.length, 'chauffeur')}>
        <SearchBox label="Chercher un chauffeur" placeholder="Nom, plaque, téléphone" />
      </PageHead>
      <div className="mb-5">
        <Choice
          name="review"
          label="Dossier"
          options={[{ value: '', label: 'Tous' }, ...REVIEWS.map((value) => ({ value, label: REVIEW[value] }))]}
        />
      </div>

      {drivers.length === 0 && (
        <div className="bg-card rounded-lg border">
          {review === 'pending' && !q ? (
            <Empty title="Aucun dossier en attente">Un chauffeur qui s’inscrit dans l’application arrive ici.</Empty>
          ) : (
            <Empty title="Aucun chauffeur ne correspond">Changez de filtre, ou cherchez un nom, une plaque ou un numéro.</Empty>
          )}
        </div>
      )}

      {waiting.length > 0 && (
        <section aria-labelledby="attente" className="mb-8">
          <h2 id="attente" className="mb-3 text-2xl">
            À valider
          </h2>
          <ul className="grid gap-4 xl:grid-cols-2">
            {waiting.map((driver) => (
              <li key={driver.id} className="bg-card border-foreground overflow-hidden rounded-lg border-2">
                <div className="bg-taxi text-board flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <Link href={`/chauffeurs/${driver.id}`} className="font-display text-2xl font-bold underline-offset-4 hover:underline">
                    {driver.name}
                  </Link>
                  <Plate>{driver.vehicle.plate}</Plate>
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5">
                  <VehicleArt kind={driver.vehicle.kind} className="w-24" />
                  <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    <dt className="text-muted-foreground">Véhicule</dt>
                    <dd className="font-semibold">
                      {KIND[driver.vehicle.kind]}, {driver.vehicle.model}, {driver.vehicle.color.toLowerCase()}
                    </dd>
                    <dt className="text-muted-foreground">Permis</dt>
                    <dd className="font-semibold">{driver.licence}</dd>
                    <dt className="text-muted-foreground">Téléphone</dt>
                    <dd className="font-semibold">{phone(driver.phone)}</dd>
                    <dt className="text-muted-foreground">Inscription</dt>
                    <dd className="font-semibold">{shortDate(driver.createdAt)}</dd>
                  </dl>
                </div>
                <div className="flex items-center justify-between border-t px-5 py-4">
                  <Decisions id={driver.id} name={driver.name} review={driver.review} />
                  {driver.demo && <Tag>Démo</Tag>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section aria-label="Autres chauffeurs" className="bg-card relative overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[56rem] text-left">
            <thead className="text-muted-foreground text-sm">
              <tr className="[&>th]:px-5 [&>th]:py-3 [&>th]:font-semibold">
                <th scope="col">Chauffeur</th>
                <th scope="col">Véhicule</th>
                <th scope="col">État</th>
                <th scope="col" className="text-right">
                  Note
                </th>
                <th scope="col" className="text-right">
                  Courses
                </th>
                <th scope="col" className="text-right">
                  Gagné
                </th>
              </tr>
            </thead>
            <tbody>
              {others.map((driver) => (
                <tr key={driver.id} className="hover:bg-accent relative border-t [&>td]:px-5 [&>td]:py-3">
                  <td>
                    <Link href={`/chauffeurs/${driver.id}`} className="block font-semibold underline-offset-4 after:absolute after:inset-0 hover:underline">
                      {driver.name}
                    </Link>
                    <span className="text-muted-foreground text-sm">{phone(driver.phone)}</span>
                  </td>
                  <td>
                    <span className="flex items-center gap-3">
                      <Plate>{driver.vehicle.plate}</Plate>
                      <span className="text-muted-foreground text-sm">
                        {KIND[driver.vehicle.kind]}, {driver.vehicle.model}
                      </span>
                    </span>
                  </td>
                  <td>
                    <span className="flex items-center gap-2">
                      {driver.review === 'approved' ? (
                        <Lamp state={driver.online ? 'on' : 'off'}>{driver.online ? 'Allumé' : 'Éteint'}</Lamp>
                      ) : (
                        <Lamp state="out">{REVIEW[driver.review]}</Lamp>
                      )}
                      {driver.simulated ? <Tag>Simulation</Tag> : driver.demo && <Tag>Démo</Tag>}
                    </span>
                  </td>
                  <td className="meter text-right text-lg">
                    {driver.rating === null ? (
                      <span className="text-muted-foreground font-sans text-sm">Pas encore</span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Star className="size-3.5 fill-current" aria-hidden />
                        {driver.rating.toLocaleString('fr-FR', { minimumFractionDigits: 1 })}
                      </span>
                    )}
                  </td>
                  <td className="meter text-right text-lg">{count(driver.rides)}</td>
                  <td className="meter text-right text-lg">{francs(driver.earned)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
