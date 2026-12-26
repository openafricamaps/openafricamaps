import { useState } from 'react';
import { Failure, Loading, Notice, Section, Tabs } from '../../components/ui';
import { admin, type Usage, type UsageDay } from '../../lib/admin';
import { date, number, plural } from '../../lib/format';
import { SCOPES } from '../../lib/labels';
import { useAsync } from '../../lib/useAsync';
import { tr } from '../../lib/i18n';

export function Summary() {
  const overview = useAsync(() => admin.overview(), []);
  if (overview.error) return <Failure text={overview.error} retry={overview.reload} />;
  if (!overview.data) return <Loading />;
  const { kpis } = overview.data;
  return (
    <>
      <div className="stats">
        <Stat label={tr('Places', 'Lieux')} value={kpis.placesTotal} note={tr(`${number(kpis.customPlacesTotal)} of them added by you`, `dont ${number(kpis.customPlacesTotal)} ajoutés par vous`)} />
        <Stat label={tr('Countries ready', 'Pays prêts')} value={kpis.countriesReady} note={tr(`out of ${kpis.countriesCatalog} possible`, `sur ${kpis.countriesCatalog} possibles`)} />
        <Stat label={tr('Active keys', 'Clés actives')} value={kpis.activeKeys} note={plural(kpis.totalKeys, tr('created', 'créée'), tr('created', 'créées'))} />
        <Stat label={tr('Jobs running', 'Travaux en cours')} value={kpis.runningJobs} />
      </div>
      <UsageSection />
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="stat">
      <span className="hint">{label}</span>
      <span className="big">{number(value)}</span>
      {note && <span className="hint">{note}</span>}
    </div>
  );
}

/** Requests made with a key, for every key or only one. */
export function UsageSection({ keyId }: { keyId?: string }) {
  const [days, setDays] = useState('30');
  const usage = useAsync(() => admin.usage(Number(days), keyId), [days, keyId]);
  return (
    <Section title={tr('Requests received with a key', 'Demandes reçues avec une clé')}>
      <Tabs label={tr('Period', 'Période')} value={days} onChange={setDays} options={[{ id: '7', label: tr('7 days', '7 jours') }, { id: '30', label: tr('30 days', '30 jours') }, { id: '90', label: tr('90 days', '90 jours') }]} />
      {usage.error && <Failure text={usage.error} retry={usage.reload} />}
      {!usage.data && usage.loading && <Loading />}
      {usage.data && <UsageFigures usage={usage.data} days={Number(days)} />}
    </Section>
  );
}

function UsageFigures({ usage, days }: { usage: Usage; days: number }) {
  const [shown, setShown] = useState<UsageDay | null>(null);
  if (usage.totals.requests === 0) return <Notice>{tr('No request with a key over this period. Requests without a key are not counted here.', 'Aucune demande avec une clé sur cette période. Les demandes sans clé ne sont pas comptées ici.')}</Notice>;
  const series = fillDays(usage.days, days);
  const most = Math.max(...series.map((day) => day.requests));
  const domains = Object.entries(usage.byDomain).sort((a, b) => b[1] - a[1]);
  const topDomain = domains[0]?.[1] ?? 1;
  return (
    <>
      <p>
        <strong>{number(usage.totals.requests)}</strong> {tr('requests,', 'demandes,')} <strong>{number(usage.totals.errors)}</strong> {tr('with an error', 'en erreur')}
      </p>
      <p className="hint" aria-live="polite">
        {shown ? tr(`${date(shown.date)}: ${number(shown.requests)} requests, ${number(shown.errors)} with an error`, `${date(shown.date)} : ${number(shown.requests)} demandes, ${number(shown.errors)} en erreur`) : tr(`Highest: ${number(most)} requests in one day`, `Le plus haut : ${number(most)} demandes en un jour`)}
      </p>
      <div className="days" onMouseLeave={() => setShown(null)}>
        {series.map((day) => (
          <button
            key={day.date} type="button" aria-label={`${date(day.date)} : ${number(day.requests)} demandes`}
            onMouseEnter={() => setShown(day)} onFocus={() => setShown(day)} onBlur={() => setShown(null)}
          >
            <i style={{ height: day.requests ? `max(3px, ${(day.requests / most) * 100}%)` : 0 }} />
          </button>
        ))}
      </div>
      <div className="row hint"><span className="grow">{date(series[0].date)}</span><span>{date(series[series.length - 1].date)}</span></div>
      <h3>{tr('By service', 'Par service')}</h3>
      <ul className="bars">
        {domains.map(([domain, count]) => (
          <li key={domain}>
            <span>{SCOPES[domain] ?? domain}</span><span className="value">{number(count)}</span>
            <span className="bar" style={{ width: `${(count / topDomain) * 100}%` }} aria-hidden />
          </li>
        ))}
      </ul>
      <details>
        <summary>{tr('Show the table', 'Voir le tableau')}</summary>
        <div className="table">
          <table>
            <thead><tr><th>{tr('Day', 'Jour')}</th><th className="num">{tr('Requests', 'Demandes')}</th><th className="num">{tr('Errors', 'Erreurs')}</th></tr></thead>
            <tbody>{usage.days.map((day) => <tr key={day.date}><td>{date(day.date)}</td><td className="num">{number(day.requests)}</td><td className="num">{number(day.errors)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}

/** The service leaves out the days without requests. */
function fillDays(days: UsageDay[], count: number): UsageDay[] {
  const known = new Map(days.map((day) => [day.date, day]));
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(Date.now() - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return known.get(day) ?? { date: day, requests: 0, units: 0, errors: 0 };
  });
}
