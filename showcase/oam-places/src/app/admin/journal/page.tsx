import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyList, PageTitle, Pagination, link, table, type SearchParams } from '@/components/admin/parts';
import { KIND_NAMES, type ContributionKind } from '@/domain/contribution';
import { ROLE_NAMES, type Role } from '@/domain/roles';
import { placePath } from '@/domain/place';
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
        <div className={table.wrap}>
          <table className={table.root}>
            <thead className={table.head}>
              <tr>
                <th scope="col">Quand</th>
                <th scope="col">Décision</th>
                <th scope="col">Précisions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={table.row}>
                  <td className="figures whitespace-nowrap text-muted-foreground">
                    {formatMoment(row.createdAt, timeZone)}
                  </td>
                  <td className="min-w-64">
                    <span className="font-semibold">{row.actorName}</span> {ACTIONS[row.action] ?? row.action}{' '}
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
                  </td>
                  <td className="min-w-52 text-muted-foreground">{sayDetail(row.detail)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} size={PAGE_SIZE} total={total} href={(to) => link('/admin/journal', { page: to })} />
    </>
  );
}
