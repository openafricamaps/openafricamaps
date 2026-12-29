import { Check, Clock, EyeOff, Inbox, PencilLine, Plus, Send } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FilterLinks, PageTitle, link, type SearchParams } from '@/components/admin/parts';
import { WeeklyChart } from '@/components/admin/weekly-chart';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { CategoryIcon } from '@/components/ui/icons';
import { Item, ItemContent, ItemMedia, ItemTitle } from '@/components/ui/item';
import { PersonAvatar } from '@/components/ui/person-avatar';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { categoryName } from '@/domain/categories';
import { toneOf, type Tone } from '@/domain/tones';
import { formatHours, formatNumber, plural } from '@/lib/format';
import { STATISTICS_WEEKS, statistics } from '@/server/admin';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Vue d’ensemble' };

const PERIODS = [
  { days: 30, name: '30 jours' },
  { days: 90, name: '90 jours' },
  { days: 365, name: 'Un an' },
];

export default async function OverviewPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePage('readStatistics', '/admin');
  const asked = Number((await searchParams).periode);
  const days = PERIODS.find((period) => period.days === asked)?.days ?? 90;
  const stats = await statistics(days);
  const answered = stats.accepted + stats.rejected;

  return (
    <>
      <PageTitle
        aside={
          <FilterLinks
            label="Période"
            options={PERIODS.map((period) => ({
              name: period.name,
              href: link('/admin', { periode: period.days === 90 ? undefined : period.days }),
              active: period.days === days,
            }))}
          />
        }
      >
        Vue d’ensemble
      </PageTitle>

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Figure
          name="En attente"
          icon={<Inbox />}
          tone="terre"
          value={formatNumber(stats.pending)}
          detail={
            stats.oldestPendingHours === null ? (
              'La file est vide'
            ) : (
              <Link href="/admin/moderation" className="link">
                La plus ancienne : {formatHours(stats.oldestPendingHours)}
              </Link>
            )
          }
        />
        <Figure
          name="Reçues"
          icon={<Send />}
          tone="fleuve"
          value={formatNumber(stats.received)}
          detail={`de ${plural(stats.contributors, 'personne')}`}
        />
        <Figure
          name="Acceptées"
          icon={<Check />}
          tone="feuille"
          value={answered > 0 ? `${Math.round((stats.accepted / answered) * 100)} %` : '–'}
          detail={answered > 0 ? `${stats.accepted} sur ${plural(answered, 'réponse')}` : 'Aucune réponse'}
        />
        <Figure
          name="Délai de réponse"
          icon={<Clock />}
          tone="nuit"
          value={stats.medianReviewHours === null ? '–' : formatHours(stats.medianReviewHours)}
          detail="Une réponse sur deux est plus rapide"
        />
      </dl>

      <Panel title={`Contributions reçues par semaine, depuis ${STATISTICS_WEEKS} semaines`} className="mt-4">
        <WeeklyChart weeks={stats.weeks} />
      </Panel>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Ranking
          title="Par catégorie"
          rows={stats.categories.map((row) => ({ name: categoryName(row.category), value: row.total, category: row.category }))}
        />
        <Ranking title="Par quartier" rows={stats.localities.map((row) => ({ name: row.name, value: row.total }))} />
        <Panel title="Qui contribue">
          {stats.topContributors.length === 0 ? (
            <p className="text-muted-foreground">Personne sur cette période.</p>
          ) : (
            <Table className="[&_td]:px-1.5 [&_th]:px-1.5">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="pl-0!">
                    Nom
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Envoyées
                  </TableHead>
                  <TableHead scope="col" className="pr-0! text-right">
                    Acceptées
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="figures">
                {stats.topContributors.map((person, i) => (
                  <TableRow key={i}>
                    <TableHead scope="row" className="pl-0! font-normal whitespace-normal">
                      <span className="flex items-center gap-2.5">
                        <PersonAvatar name={person.name} className="size-7" />
                        {person.name}
                      </span>
                    </TableHead>
                    <TableCell className="text-right">{person.sent}</TableCell>
                    <TableCell className="pr-0! text-right">{person.accepted}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </div>

      <Panel title="Ce que le guide ajoute à OpenAfricaMaps, depuis le début" className="mt-4">
        <ul className="grid gap-3 sm:grid-cols-3">
          {(
            [
              [stats.placesAdded, 'lieu ajouté', 'lieux ajoutés', 'ajoutes', <Plus key="i" />, 'feuille'],
              [stats.placesCorrected, 'fiche corrigée', 'fiches corrigées', 'corriges', <PencilLine key="i" />, 'or'],
              [stats.placesHidden, 'lieu retiré', 'lieux retirés', 'retires', <EyeOff key="i" />, 'hibiscus'],
            ] as const
          ).map(([value, one, many, filter, icon, tone]) => (
            <li key={filter}>
              <Item asChild variant="outline" size="sm">
                <Link href={`/admin/lieux?etat=${filter}`}>
                  <ItemMedia>
                    <IconTile tone={tone}>{icon}</IconTile>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="figures">{plural(Number(value), one, many)}</ItemTitle>
                  </ItemContent>
                </Link>
              </Item>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function Figure({
  name,
  value,
  detail,
  icon,
  tone,
}: {
  name: string;
  value: string;
  detail: ReactNode;
  icon: ReactNode;
  tone: Tone;
}) {
  return (
    <Card className="gap-2 px-4 py-4 sm:px-5">
      <dt className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <IconTile tone={tone}>{icon}</IconTile>
        {name}
      </dt>
      <dd>
        <span className="title figures block text-2xl">{value}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{detail}</span>
      </dd>
    </Card>
  );
}

/** Un bloc de la page : son titre, puis son contenu. */
function Panel({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={className}>
      <Card className="h-full gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>
            <h2 className="leading-snug">{title}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5">{children}</CardContent>
      </Card>
    </section>
  );
}

/** Un classement en barres, la valeur écrite au bout ; une catégorie garde sa couleur. */
function Ranking({ title, rows }: { title: string; rows: { name: string; value: number; category?: string }[] }) {
  const most = Math.max(1, ...rows.map((row) => row.value));
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Rien sur cette période.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.name} data-tone={toneOf(row.category)}>
              <span className="flex justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  {row.category && <CategoryIcon category={row.category} className="size-4 shrink-0 text-tone" />}
                  <span className="truncate">{row.name}</span>
                </span>
                <span className="figures font-medium">{row.value}</span>
              </span>
              <Progress aria-hidden value={(row.value / most) * 100} className="mt-1.5 h-2 bg-tone-wash [&>[data-slot=progress-indicator]]:bg-tone" />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
