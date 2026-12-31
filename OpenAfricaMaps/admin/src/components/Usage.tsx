import { ChartNoAxesColumn } from 'lucide-react';
import { useState } from 'react';
import {
  Chart,
  ChartCursor,
  ChartGrid,
  ChartMarks,
  ChartPlot,
  ChartTooltip,
  ChartXAxis,
  ChartYAxis,
} from '@/components/keyframery/chart';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/keyframery/collapsible';
import { SegmentedControl, SegmentedControlItem } from '@/components/keyframery/segmented-control';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/keyframery/table';
import { api, type Usage as Report, type UsageDay } from '@/lib/api';
import { day, number, percent } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { SCOPES } from '@/lib/labels';
import { useAsync } from '@/lib/use-async';
import { Failure, Loading, Nothing } from './ui';

const PERIODS = { '7': tr('7 days', '7 jours'), '30': tr('30 days', '30 jours'), '90': tr('90 days', '90 jours') };
const REQUESTS = tr('Requests', 'Demandes');

/** Requests made with a key, for every key or only one. */
export function Usage({ keyId }: { keyId?: string }) {
  const [days, setDays] = useState('30');
  const usage = useAsync(() => api.usage(Number(days), keyId), [days, keyId]);
  return (
    <div className="grid gap-5">
      <SegmentedControl aria-label={tr('Period', 'Période')} value={days} onValueChange={(next) => next && setDays(next)}>
        {Object.entries(PERIODS).map(([id, label]) => (
          <SegmentedControlItem key={id} value={id}>
            {label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      {usage.error && <Failure text={usage.error} retry={usage.reload} />}
      {!usage.data && usage.loading && <Loading />}
      {usage.data && <Figures usage={usage.data} days={Number(days)} />}
    </div>
  );
}

function Figures({ usage, days }: { usage: Report; days: number }) {
  const { requests, errors } = usage.totals;
  if (requests === 0) {
    return (
      <Nothing icon={ChartNoAxesColumn} title={tr('No request with a key', 'Aucune demande avec une clé')}>
        {tr('Requests without a key are not counted here.', 'Les demandes sans clé ne sont pas comptées ici.')}
      </Nothing>
    );
  }
  const series = fillDays(usage.days, days);
  const domains = Object.entries(usage.byDomain).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <p className="text-[13px] text-muted-foreground">
        <strong className="mr-1.5 text-[26px] font-semibold tracking-tight text-foreground tabular-nums">{number(requests)}</strong>
        {tr('requests, of which', 'demandes, dont')} {number(errors)} {tr('with an error', 'en erreur')} ({percent(Math.round((errors / requests) * 1000) / 10)})
      </p>
      <Chart
        aria-label={tr('Requests per day', 'Demandes par jour')}
        className="[--chart-height:14rem]"
        type="bar"
        data={series.map((item) => ({ date: item.date, requests: item.requests }))}
        config={{ requests: { label: REQUESTS, color: 'var(--chart-1)' } }}
        categoryKey="date"
        formatCategory={(date) => day(date)}
        formatValue={number}
        formatTick={number}
      >
        <ChartYAxis />
        <ChartPlot>
          <ChartGrid />
          <ChartCursor />
          <ChartMarks />
          <ChartTooltip />
        </ChartPlot>
        <ChartXAxis />
      </Chart>
      <div>
        <h3 className="mb-3 text-[13px] font-medium">{tr('By service', 'Par service')}</h3>
        <ul className="grid gap-2.5">
          {domains.map(([domain, count]) => (
            <li key={domain} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-[13px]">
              <span className="truncate">{SCOPES[domain] ?? domain}</span>
              <span className="text-muted-foreground tabular-nums">{number(count)}</span>
              <span className="col-span-full h-1.5 rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(count / domains[0][1]) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </div>
      <Collapsible>
        <CollapsibleTrigger>{tr('Show the table', 'Voir le tableau')}</CollapsibleTrigger>
        <CollapsiblePanel>
          <Table aria-label={tr('Requests per day', 'Demandes par jour')}>
            <TableHeader>
              <TableRow>
                <TableHead>{tr('Day', 'Jour')}</TableHead>
                <TableHead className="text-right">{REQUESTS}</TableHead>
                <TableHead className="text-right">{tr('Errors', 'Erreurs')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usage.days.map((item) => (
                <TableRow key={item.date}>
                  <TableCell>{day(item.date)}</TableCell>
                  <TableCell className="text-right tabular-nums">{number(item.requests)}</TableCell>
                  <TableCell className="text-right tabular-nums">{number(item.errors)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CollapsiblePanel>
      </Collapsible>
    </>
  );
}

/** The service leaves out the days without requests. */
function fillDays(days: UsageDay[], count: number): UsageDay[] {
  const known = new Map(days.map((item) => [item.date, item]));
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.now() - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return known.get(date) ?? { date, requests: 0, units: 0, errors: 0 };
  });
}
