import { Check, EyeOff, RotateCcw, UserCog, UserX, X } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyList, PageTitle, Pagination, RowTitle, link, TableCard, type SearchParams } from '@/components/admin/parts';
import { IconTile } from '@/components/ui/icon-tile';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { KIND_NAMES, type ContributionKind } from '@/domain/contribution';
import { ROLE_NAMES, type Role } from '@/domain/roles';
import { placePath } from '@/domain/place';
import type { Tone } from '@/domain/tones';
import { city } from '@/lib/env';
import { formatMoment } from '@/lib/format';
import { auditEntries } from '@/server/admin';
import { PAGE_SIZE } from '@/server/contributions';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Journal' };

const ACTIONS: Record<string, string> = {
  'contribution.accepted': 'a accepté',
  'contribution.rejected': 'a refusé',
  'place.hidden': 'a retiré',
  'place.published': 'a remis',
  'place.correction_dropped': 'a supprimé la correction de',
  'user.role_changed': 'a changé le rôle de',
  'user.suspended': 'a suspendu',
  'user.restored': 'a rétabli',
};

/** Ce que la décision a fait : accordé, repris, ou réglé un compte. */
function look(action: string): { icon: ReactNode; tone: Tone } {
  if (action === 'contribution.accepted') return { icon: <Check />, tone: 'feuille' };
  if (action === 'contribution.rejected') return { icon: <X />, tone: 'hibiscus' };
  if (action === 'place.hidden') return { icon: <EyeOff />, tone: 'hibiscus' };
  if (action === 'user.suspended') return { icon: <UserX />, tone: 'hibiscus' };
  if (action.startsWith('user.')) return { icon: <UserCog />, tone: 'nuit' };
  return { icon: <RotateCcw />, tone: 'fleuve' };
}

/** Les valeurs du journal, dites avec les mots de l'interface. */
function sayDetail(detail: Record<string, string>): string {
  const names: Record<string, string> = { ...KIND_NAMES, ...ROLE_NAMES } satisfies Record<ContributionKind | Role, string>;
  const { type, avant, après, ...rest } = detail;
  const say = (value: string) => names[value] ?? value;
  return [
    type && say(type),
    avant && après && `${say(avant)}, puis ${say(après).toLowerCase()}`,
    ...Object.entries(rest).map(([key, value]) => `${key.replace(/^./, (c) => c.toUpperCase())} : ${say(value)}`),
  ]
    .filter((part) => !!part)
    .map((part) => String(part).replace(/\.$/, ''))
    .join('. ');
}

export default async function LogPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePage('readAuditLog', '/admin/journal');
  const page = Math.max(1, Math.floor(Number((await searchParams).page)) || 1);
  const { rows, total } = await auditEntries(page);
  const { timeZone } = city();

  return (
    <>
      <PageTitle>Journal</PageTitle>
      <p className="-mt-4 mb-6 max-w-[70ch] text-muted-foreground">
        Chaque décision de l’équipe, de la plus récente à la plus ancienne. Rien dans le guide ne permet de les
        changer.
      </p>
      {rows.length === 0 ? (
        <EmptyList>Aucune décision pour l’instant.</EmptyList>
      ) : (
        <TableCard>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Quand</TableHead>
              <TableHead scope="col">Décision</TableHead>
              <TableHead scope="col">Précisions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="figures whitespace-nowrap text-muted-foreground">
                  {formatMoment(row.createdAt, timeZone)}
                </TableCell>
                <TableCell className="min-w-72 whitespace-normal">
                  <RowTitle media={<IconTile tone={look(row.action).tone}>{look(row.action).icon}</IconTile>}>
                    <span className="font-medium">{row.actorName}</span> {ACTIONS[row.action] ?? row.action}{' '}
                    {row.action.startsWith('contribution.') ? (
                      <Link href={`/admin/moderation/${row.subjectId}`} className="link">
                        {row.subject}
                      </Link>
                    ) : row.action.startsWith('place.') ? (
                      <Link href={placePath({ id: row.subjectId, name: row.subject })} className="link">
                        {row.subject}
                      </Link>
                    ) : (
                      row.subject
                    )}
                  </RowTitle>
                </TableCell>
                <TableCell className="min-w-52 whitespace-normal text-muted-foreground">{sayDetail(row.detail)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableCard>
      )}
      <Pagination page={page} size={PAGE_SIZE} total={total} href={(to) => link('/admin/journal', { page: to })} />
    </>
  );
}
