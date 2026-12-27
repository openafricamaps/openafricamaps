import { CircleAlert, OctagonAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { doubts } from '@/lib/doubts';
import { ACTION, count, day, DEAL, FEATURE, francs, KIND, moment, PAPERS, phone, plural, price, REASON, STATUS } from '@/lib/format';
import type { Case } from '@/lib/types';
import { config, photo } from '@/server/config';
import { Decision } from './decision';
import { EstateMap } from './estate-map';
import { Photos } from './photos';
import { DemoTag, Plate, Tag } from './plate';

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-2 font-bold">{title}</h2>
    {children}
  </section>
);
const months = (value?: number) => (value === undefined ? undefined : value === 0 ? 'Aucun' : `${value} mois`);

/** Le dossier d'une annonce : tout ce qu'il faut pour décider, sans changer de page. */
export function CaseView({ found, now, after }: { found: Case; now: Date; after?: string }) {
  const { listing, spot, landmark, owner, twins, reports, history, reviewNote } = found;
  const { card } = listing;
  const open = reports.filter((report) => !report.closedAt);
  const flagged = doubts(found, now);
  const facts: [string, ReactNode][] = [
    ['Surface', card.surface && `${count(card.surface)} m²`],
    [card.deal === 'rent' ? 'Loyer au m²' : 'Prix au m²', card.surface && card.price && francs(card.price / card.surface)],
    ['Pièces', card.rooms && `${card.rooms}${card.bedrooms ? `, dont ${plural(card.bedrooms, 'chambre')}` : ''}`],
    ['Étage', listing.floor === undefined ? undefined : listing.floor === 0 ? 'Rez-de-chaussée' : listing.floor],
    ['Avance', months(listing.advanceMonths)],
    ['Caution', months(listing.depositMonths)],
    ['Frais d’agence', months(listing.feeMonths)],
    ['Pour entrer', listing.moveIn && francs(listing.moveIn)],
    ['Papiers', listing.papers && PAPERS[listing.papers]],
    ['Équipement', listing.features.map((feature) => FEATURE[feature] ?? feature).join(', ')],
  ];

  return (
    <article aria-labelledby="titre">
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <Plate>N° {card.number}</Plate>
          <Tag tone={card.status === 'pending' ? 'banco' : card.status === 'published' ? 'olive' : 'plain'}>{STATUS[card.status]}</Tag>
          <Tag>
            {DEAL[card.deal]}, {KIND[card.kind].toLowerCase()}
          </Tag>
          <DemoTag when={card.demo} />
        </div>
        <h1 id="titre" className="mt-3 text-2xl font-extrabold tracking-tight">
          {card.title}
        </h1>
        <p className="mt-0.5 text-xl font-bold">
          {price(card)}
          {card.previousPrice && <s className="text-soft ml-3 text-base font-normal">{francs(card.previousPrice)}</s>}
        </p>
      </header>

      <div className="grid gap-x-8 gap-y-7 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-7">
          <Photos photos={listing.photos.map((one) => ({ id: one.id, url: photo(one.url), small: photo(one.small) }))} title={card.title} />
          <Part title="Description">
            <p className="max-w-[65ch] whitespace-pre-line">{listing.description || 'Aucune description.'}</p>
          </Part>
          <dl className="border-line grid gap-x-8 border-t sm:grid-cols-2">
            {facts.map(([name, value]) =>
              value ? (
                <div key={name} className="border-line flex justify-between gap-4 border-b py-2.5 last:sm:col-span-2">
                  <dt className="text-soft shrink-0">{name}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </div>

        <div className="grid content-start gap-7">
          <Part title="À vérifier">
            {flagged.length + twins.length + open.length === 0 ? (
              <p className="text-soft">Rien d’inhabituel dans ce que la console sait repérer. Les photos et le texte restent à lire.</p>
            ) : (
              <ul className="grid gap-2">
                {open.map((report) => (
                  <Doubt key={report.id} stop>
                    <strong>{REASON[report.reason]}</strong>, d’après {report.by}. {report.details}
                  </Doubt>
                ))}
                {twins.map((twin) => (
                  <Doubt key={twin.id}>
                    Même type de bien à moins de 50 m :{' '}
                    <Link href={`/annonces/${twin.id}`} className="font-semibold underline underline-offset-2">
                      n° {twin.number}, {price(twin)}
                    </Link>
                    . Peut-être deux fois le même.
                  </Doubt>
                ))}
                {flagged.map(({ level, text }) => (
                  <Doubt key={text} stop={level === 'stop'}>
                    {text}
                  </Doubt>
                ))}
              </ul>
            )}
          </Part>

          <Part title="Où">
            {spot ? (
              <EstateMap
                source={config().maps}
                door={spot}
                shown={card.exact ? null : (card.point ?? null)}
                twins={twins.flatMap((twin) => (twin.point && twin.exact ? [{ number: twin.number, point: twin.point }] : []))}
              />
            ) : (
              <p className="text-soft">Aucune position.</p>
            )}
            <p className="mt-2">
              {[card.locality, card.area].filter(Boolean).join(', ') || 'Quartier inconnu'}
              {landmark && `. ${landmark}.`}
            </p>
            {listing.hint && <p className="text-soft">« {listing.hint} »</p>}
            {!card.exact && <p className="text-soft mt-1">Le public ne voit que le cercle de 350 m, jamais la porte.</p>}
          </Part>

          <Part title="Annonceur">
            <p className="font-semibold">
              <Link href={`/membres?q=${encodeURIComponent(owner.phone)}`} className="underline underline-offset-2">
                {owner.name}
              </Link>
              {owner.kind === 'agency' && ', agence'}
            </p>
            <p className="text-soft">
              {phone(owner.phone)}, inscrit le {day(owner.since)}, {plural(owner.listings, 'annonce')} en ligne
            </p>
          </Part>

          {reviewNote && (
            <Part title="Dernière note à l’annonceur">
              <p>{reviewNote}</p>
            </Part>
          )}
          {history.length > 0 && (
            <Part title="Historique">
              <ol className="grid gap-1.5">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <span className="text-soft">{moment(entry.createdAt)} :</span> {entry.actor} {ACTION[entry.action] ?? entry.action} l’annonce
                    {entry.note && `. « ${entry.note} »`}
                  </li>
                ))}
              </ol>
            </Part>
          )}
        </div>
      </div>
      <div className="mt-8">
        <Decision id={card.id} number={card.number} status={card.status} after={after} />
      </div>
    </article>
  );
}

function Doubt({ stop = false, children }: { stop?: boolean; children: ReactNode }) {
  const Icon = stop ? OctagonAlert : CircleAlert;
  return (
    <li className={`flex gap-3 rounded-md px-3 py-2.5 ${stop ? 'bg-stop-wash' : 'bg-banco-wash'}`}>
      <Icon className={`mt-0.5 size-5 shrink-0 ${stop ? 'text-stop' : 'text-banco'}`} aria-label={stop ? 'Grave' : 'À regarder'} />
      <p>{children}</p>
    </li>
  );
}
