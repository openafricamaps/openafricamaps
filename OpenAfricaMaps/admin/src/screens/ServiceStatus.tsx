import { RotateCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/keyframery/button';
import { Failure, Loading, Page, Panel, Row, Rows, Status } from '@/components/ui';
import { api } from '@/lib/api';
import { countryName, dateTime } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { FEATURES, isServiceUp, modeLabel, SERVICES } from '@/lib/labels';
import { useAsync } from '@/lib/use-async';


export function ServiceStatus() {
  const health = useAsync(() => api.health(), []);
  const capabilities = useAsync(() => api.capabilities(), []);
  return (
    <Page
      title={tr('Status of the service', 'État du service')}
      text={health.data && tr(`Checked on ${dateTime(health.data.timestamp)}.`, `Vérifié le ${dateTime(health.data.timestamp)}.`)}
      actions={
        <Button disabled={health.loading} onClick={health.reload}>
          <RotateCw /> {tr('Check again', 'Vérifier de nouveau')}
        </Button>
      }
    >
      <Panel title={tr('Programs', 'Programmes')} flush>
        {health.error && <div className="px-5 pb-5"><Failure text={health.error} retry={health.reload} /></div>}
        {!health.data && health.loading && <Loading lines={5} />}
        {health.data && (
          <Rows>
            {Object.entries(health.data.services).map(([name, state]) => (
              <Row key={name} title={SERVICES[name] ?? name} text={state === 'ok' ? undefined : state}>
                <Status tone={isServiceUp(state) ? 'good' : 'bad'}>
                  {isServiceUp(state) ? tr('Working', 'En marche') : tr('Not working', 'Arrêté')}
                </Status>
              </Row>
            ))}
            <Row title={tr('Countries served', 'Pays servis')} text={health.data.countries.map(countryName).join(', ') || tr('None', 'Aucun')} />
          </Rows>
        )}
      </Panel>
      <Panel title={tr('What the service offers', 'Ce que le service propose')} text={tr('What an application gets from this service right now.', "Ce qu'une application obtient de ce service en ce moment.")} flush>
        {capabilities.error && <div className="px-5 pb-5"><Failure text={capabilities.error} retry={capabilities.reload} /></div>}
        {!capabilities.data && capabilities.loading && <Loading lines={6} />}
        {capabilities.data && (
          <Rows>
            <Row title={tr('Means of transport', 'Moyens de transport')} text={capabilities.data.modes.map(modeLabel).join(', ')} />
            {Object.entries(capabilities.data.features).map(([name, on]) => (
              <Row key={name} title={FEATURES[name] ?? name}>
                <Status tone={on ? 'good' : 'neutral'}>{on ? tr('Yes', 'Oui') : tr('No', 'Non')}</Status>
              </Row>
            ))}
          </Rows>
        )}
      </Panel>
      <Metrics />
      <p className="text-[13px] text-muted-foreground">
        <a className="font-medium text-primary underline-offset-4 hover:underline dark:text-ring" href="/v1/legal" target="_blank" rel="noreferrer">
          {tr('Legal page shown to visitors', 'Page légale montrée aux visiteurs')}
        </a>
      </p>
    </Page>
  );
}

function Metrics() {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = () => {
    setError(null);
    api.metrics().then(setText, (failure: Error) => setError(failure.message));
  };
  return (
    <Panel
      title={tr('Technical figures', 'Mesures techniques')}
      text={tr('The same as /metrics, for Prometheus or a support request.', "Les mêmes que /metrics, pour Prometheus ou une demande d'aide.")}
      actions={<Button size="sm" onClick={text === null ? read : () => setText(null)}>{text === null ? tr('Show', 'Afficher') : tr('Hide', 'Masquer')}</Button>}
    >
      {error && <Failure text={error} retry={read} />}
      {text !== null && (
        <pre tabIndex={0} className="max-h-96 overflow-auto rounded-[10px] bg-muted p-3 font-mono text-[12px] leading-5">
          {text}
        </pre>
      )}
    </Panel>
  );
}
