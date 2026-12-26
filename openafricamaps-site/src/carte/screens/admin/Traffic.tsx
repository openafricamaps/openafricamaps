import { useState } from 'react';
import { FileButton } from '../../components/FileButton';
import { PrefillButton } from '../../components/PrefillButton';
import { EXAMPLE } from '../../lib/examples';
import { Button, Confirm, Failure, Field, Notice, Section, Switch, toast } from '../../components/ui';
import { admin } from '../../lib/admin';
import { plural } from '../../lib/format';
import { errorText } from '../../lib/oam';
import { segmentsOf } from '../../lib/speeds';
import { parseTable } from '../../lib/tables';
import { tr } from '../../lib/i18n';

/** Real speeds measured by a fleet, used to compute the trips. */
export function Traffic() {
  const [text, setText] = useState('');
  const [refresh, setRefresh] = useState(true);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { segments, skipped } = segmentsOf(parseTable(text));

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const { updatedSegments, jobId } = await admin.trafficSpeeds(segments, refresh);
      toast(`${plural(updatedSegments, tr('speed saved', 'vitesse enregistrée'), tr('speeds saved', 'vitesses enregistrées'))}${jobId ? tr(', computation queued', ', calcul mis en attente') : ''}`);
      setText('');
    } catch (failure) {
      setError(errorText(failure));
    }
    setBusy(false);
    setAsking(false);
  };
  return (
    <Section title={tr('Traffic speeds', 'Vitesses de circulation')}>
      <p className="hint">{tr('If your vehicles record their speed, give it here: the travel times will be closer to reality. Each upload replaces the previous one.', 'Si vos véhicules enregistrent leur vitesse, donnez-la ici : les durées de trajet seront plus justes. Chaque envoi remplace le précédent.')}</p>
      <Field label={tr('One piece of road per line', 'Une portion de route par ligne')} hint={tr('OSM start point, OSM end point, speed in km/h (1 to 150)', 'Point OSM de départ, point OSM d\'arrivée, vitesse en km/h (1 à 150)')}>
        <textarea value={text} spellCheck={false} placeholder="1234567,1234568,18" onChange={(event) => setText(event.target.value)} />
      </Field>
      <div className="row"><FileButton label={tr('Open a CSV', 'Ouvrir un CSV')} accept=".csv,.txt,text/csv" onText={setText} /><PrefillButton onClick={() => { setText(EXAMPLE.speeds); setRefresh(false); }} /></div>
      {text === EXAMPLE.speeds && <Notice tone="warn">{tr('Real road points in Bamako, but made-up speeds: do not apply them on a service in use.', 'Vrais points de route à Bamako, mais vitesses inventées : ne les appliquez pas sur un service utilisé.')}</Notice>}
      <Switch checked={refresh} onChange={setRefresh}>{tr('Apply to the routes at once', 'Appliquer tout de suite aux trajets')}</Switch>
      {skipped > 0 && <Notice tone="warn">{plural(skipped, tr('line skipped', 'ligne ignorée'), tr('lines skipped', 'lignes ignorées'))}{tr(': two numbers and a speed are needed.', ' : il faut deux numéros et une vitesse.')}</Notice>}
      {error && <Failure text={error} />}
      <Button look="main" disabled={segments.length === 0} busy={busy} onClick={() => setAsking(true)}>{tr('Send', 'Envoyer')} {segments.length > 0 && plural(segments.length, tr('speed', 'vitesse'))}</Button>
      {asking && (
        <Confirm
          title={tr('Replace the speeds?', 'Remplacer les vitesses ?')} text={tr(`The speeds already saved will be replaced by these ${plural(segments.length, 'line')}.${refresh ? ' The computation keeps the machine busy for a few minutes.' : ''}`, `Les vitesses déjà enregistrées seront remplacées par ces ${plural(segments.length, 'ligne')}.${refresh ? ' Le calcul occupe la machine quelques minutes.' : ''}`)}
          action={tr('Replace', 'Remplacer')} busy={busy} onConfirm={() => void send()} onClose={() => setAsking(false)}
        />
      )}
    </Section>
  );
}
