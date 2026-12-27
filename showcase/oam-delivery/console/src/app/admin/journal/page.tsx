import type { AuditEntry, Page } from '@contract';
import type { Metadata, Route } from 'next';
import { Empty, Enamel, PageHead, Pager, Table } from '@/components/page';
import { dayAndTime } from '@/lib/format';
import { one, type Search } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Journal' };

const ACTION: Record<string, string> = {
  'admin.created': 'Compte d’équipe créé',
  'shop.created': 'Demande d’un commerce',
  'shop.approved': 'Commerce validé',
  'shop.refused': 'Commerce refusé',
  'courier.approved': 'Livreur validé',
  'courier.refused': 'Livreur refusé',
  'user.suspended': 'Compte suspendu',
  'user.restored': 'Accès rendu',
  'order.cancelled': 'Commande annulée',
  'order.closed': 'Commande marquée remise',
  'tariff.changed': 'Tarif changé',
};

export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  const cursor = one((await searchParams).suite);
  const page = await read<Page<AuditEntry>>('/admin/audit', { cursor, limit: 50 });
  return (
    <>
      <PageHead title="Journal" note="Chaque décision de l’équipe, avec son auteur. Rien ne s’efface d’ici." />
      <Enamel className="mt-6">
        {page.rows.length === 0 ? (
          <Empty motif="bread" title="Aucune décision encore" />
        ) : (
          <>
            <Table label="Décisions" head={['Quand', 'Décision', 'Sur', 'Par']}>
              {page.rows.map((entry) => (
                <tr key={entry.id}>
                  <td className="text-muted-foreground whitespace-nowrap">{dayAndTime(entry.at)}</td>
                  <td className="font-semibold">{ACTION[entry.action] ?? entry.action}</td>
                  <td>
                    {entry.target}
                    {entry.details && <span className="text-muted-foreground block">{entry.details}</span>}
                  </td>
                  <td>{entry.actor ?? 'Compte supprimé'}</td>
                </tr>
              ))}
            </Table>
            <Pager shown={page.rows.length} total={page.total} next={page.next ? (`/admin/journal?suite=${encodeURIComponent(page.next)}` as Route) : null} first={cursor ? '/admin/journal' : null} />
          </>
        )}
      </Enamel>
    </>
  );
}
