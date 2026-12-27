import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, Page } from '@/components/page';
import { DemoTag, Plate, Tag } from '@/components/plate';
import { price, REASON, since } from '@/lib/format';
import type { Report } from '@/lib/types';
import { api } from '@/server/api';
import { photo } from '@/server/config';
import { ReportActions } from './report-actions';

export const metadata: Metadata = { title: 'Signalements' };

export default async function Reports() {
  const reports = await api<Report[]>('GET', '/moderation/reports');
  const now = new Date();
  return (
    <Page title="Signalements" lead="Ce que les personnes ont vu sur place ou entendu au téléphone. Le plus ancien d’abord.">
      {reports.length === 0 ? (
        <Empty title="Aucun signalement ouvert">Quand une personne signale une annonce depuis l’application, elle arrive ici.</Empty>
      ) : (
        <ul className="grid gap-4">
          {reports.map((report) => (
            <li key={report.id} className="border-line bg-surface grid gap-4 rounded-lg border p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="flex min-w-0 gap-4">
                {report.listing.photo && <img src={photo(report.listing.photo)} alt="" className="bg-sunk h-20 w-24 shrink-0 rounded object-cover max-sm:hidden" />}
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <Tag tone="stop">{REASON[report.reason] ?? report.reason}</Tag>
                    <DemoTag when={report.listing.demo} />
                    <span className="text-soft">
                      {report.by}, il y a {since(report.createdAt, now)}
                    </span>
                  </p>
                  <p className="mt-1.5 max-w-[65ch]">{report.details || 'Aucun détail.'}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-2">
                    <Plate>{report.listing.number}</Plate>
                    <Link href={`/annonces/${report.listing.id}`} className="font-semibold underline underline-offset-2">
                      {report.listing.title}
                    </Link>
                    <span className="text-soft">{price(report.listing)}</span>
                  </p>
                </div>
              </div>
              <ReportActions id={report.id} number={report.listing.number} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
