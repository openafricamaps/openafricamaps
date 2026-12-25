import { useState } from 'react';
import { Failure, Loading, Notice, Section, Tabs } from '../../components/ui';
import { admin, type Usage, type UsageDay } from '../../lib/admin';
import { date, number, plural } from '../../lib/format';
import { SCOPES } from '../../lib/labels';
import { useAsync } from '../../lib/useAsync';

export function Summary() {
  const overview = useAsync(() => admin.overview(), []);
  if (overview.error) return <Failure text={overview.error} retry={overview.reload} />;
  if (!overview.data) return <Loading />;
  const { kpis } = overview.data;
  return (
    <>
      <div className="stats">
        <Stat label="Lieux" value={kpis.placesTotal} note={`dont ${number(kpis.customPlacesTotal)} ajoutés par vous`} />
        <Stat label="Pays prêts" value={kpis.countriesReady} note={`sur ${kpis.countriesCatalog} possibles`} />
        <Stat label="Clés actives" value={kpis.activeKeys} note={plural(kpis.totalKeys, 'créée', 'créées')} />
        <Stat label="Travaux en cours" value={kpis.runningJobs} />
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
    <Section title="Demandes reçues avec une clé">
      <Tabs label="Période" value={days} onChange={setDays} options={[{ id: '7', label: '7 jours' }, { id: '30', label: '30 jours' }, { id: '90', label: '90 jours' }]} />
      {usage.error && <Failure text={usage.error} retry={usage.reload} />}
      {!usage.data && usage.loading && <Loading />}
      {usage.data && <UsageFigures usage={usage.data} days={Number(days)} />}
    </Section>
  );
}

function UsageFigures({ usage, days }: { usage: Usage; days: number }) {
  const [shown, setShown] = useState<UsageDay | null>(null);
  if (usage.totals.requests === 0) return <Notice>Aucune demande avec une clé sur cette période. Les demandes sans clé ne sont pas comptées ici.</Notice>;
  const series = fillDays(usage.days, days);
  const most = Math.max(...series.map((day) => day.requests));
  const domains = Object.entries(usage.byDomain).sort((a, b) => b[1] - a[1]);
  const topDomain = domains[0]?.[1] ?? 1;
  return (
    <>
      <p>
        <strong>{number(usage.totals.requests)}</strong> demandes, <strong>{number(usage.totals.errors)}</strong> en erreur
      </p>
      <p className="hint" aria-live="polite">
        {shown ? `${date(shown.date)} : ${number(shown.requests)} demandes, ${number(shown.errors)} en erreur` : `Le plus haut : ${number(most)} demandes en un jour`}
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
      <h3>Par service</h3>
      <ul className="bars">
        {domains.map(([domain, count]) => (
          <li key={domain}>
            <span>{SCOPES[domain] ?? domain}</span><span className="value">{number(count)}</span>
            <span className="bar" style={{ width: `${(count / topDomain) * 100}%` }} aria-hidden />
          </li>
        ))}
      </ul>
      <details>
        <summary>Voir le tableau</summary>
        <div className="table">
          <table>
            <thead><tr><th>Jour</th><th className="num">Demandes</th><th className="num">Erreurs</th></tr></thead>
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
