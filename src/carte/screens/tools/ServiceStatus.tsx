import { useState } from 'react';
import { Badge, Button, Failure, Loading, Page, Section } from '../../components/ui';
import { dateTime } from '../../lib/format';
import { FEATURES } from '../../lib/labels';
import { oam, SERVICE_URL } from '../../lib/oam';
import { server } from '../../lib/server';
import { useAsync } from '../../lib/useAsync';

interface Health { status: string; timestamp?: string; countries?: string[]; services?: Record<string, string> }
const PARTS: Record<string, string> = {
  database: 'Base de données', redis: 'Mémoire rapide', basemap: 'Fond de carte', osrm: 'Trajets voiture', osrmMoto: 'Trajets moto', osrmTruck: 'Trajets camion',
  osrmFoot: 'Trajets à pied', osrmBike: 'Trajets à vélo', osrmTricycle: 'Trajets tricycle',
};
const json = async (path: string) => (await (await server(path)).json()) as Health;

export function ServiceStatus({ back }: { back: () => void }) {
  const [showMetrics, setShowMetrics] = useState(false);
  const health = useAsync(async () => {
    const [full, live, ready, open] = await Promise.all([json('/health'), json('/health/live'), json('/health/ready'), oam().health()]);
    return { full, live: live.status === 'ok', ready: ready.status === 'ready', open: open.data.status === 'ok' };
  }, []);
  const capabilities = useAsync(() => oam().capabilities().then(({ data }) => data), []);
  const metrics = useAsync(showMetrics ? async () => (await server('/metrics')).text() : null, [showMetrics]);

  return (
    <Page title="État du service" back={back} actions={<Button look="plain" onClick={health.reload}>Actualiser</Button>}>
      {health.error && <Failure text={health.error} retry={health.reload} />}
      {health.loading && <Loading />}
      {health.data && (
        <Section>
          <ul className="stack">
            <Line label="Le programme tourne" ok={health.data.live} />
            <Line label="Prêt à répondre" ok={health.data.ready} />
            <Line label="API publique" ok={health.data.open} />
            {Object.entries(health.data.full.services ?? {}).map(([part, state]) => (
              <Line key={part} label={PARTS[part] ?? part} ok={state === 'ok' || state.startsWith('version')} detail={state === 'ok' ? undefined : state} />
            ))}
          </ul>
          <p className="hint">
            {health.data.full.timestamp && `Vérifié le ${dateTime(health.data.full.timestamp)}. `}
            Pays servis : {health.data.full.countries?.join(', ') || 'aucun'}.
          </p>
        </Section>
      )}
      <Section title="Ce que le service sait faire">
        {capabilities.error && <Failure text={capabilities.error} retry={capabilities.reload} />}
        <ul className="stack">
          {Object.entries(capabilities.data?.features ?? {}).map(([feature, on]) => (
            <li key={feature} className="row"><span className="grow">{FEATURES[feature] ?? feature}</span><Badge tone={on ? 'good' : 'neutral'}>{on ? 'Oui' : 'Non'}</Badge></li>
          ))}
        </ul>
      </Section>
      <Section title="Mesures" actions={<Button look="plain" onClick={() => setShowMetrics(!showMetrics)}>{showMetrics ? 'Masquer' : 'Afficher'}</Button>}>
        {metrics.error && <Failure text={metrics.error} />}
        {metrics.data && <pre tabIndex={0}>{metrics.data}</pre>}
      </Section>
      <p className="hint"><a href={oam().legalUrl()} target="_blank" rel="noreferrer">Licences et sources des données</a></p>
      <p className="hint">Service : {SERVICE_URL}</p>
    </Page>
  );
}

function Line({ label, ok, detail }: { label: string; ok: boolean; detail?: string }) {
  return (
    <li className="row">
      <span className="grow">{label}{detail && <span className="subtitle">{detail}</span>}</span>
      <Badge tone={ok ? 'good' : 'bad'}>{ok ? 'En marche' : 'Arrêté'}</Badge>
    </li>
  );
}
