import { useState } from 'react';
import { Failure, Loading, Section, Switch, toast } from '../../components/ui';
import { admin, settingsError } from '../../lib/admin';
import { loadService } from '../../lib/service';
import { useAsync } from '../../lib/useAsync';
import { tr } from '../../lib/i18n';

interface Item { id: string; label: string; text: string }
const ROUTING: Item = { id: 'routing', label: tr('Routes', 'Trajets'), text: tr('Compute a path and a travel time. The next five features need it.', 'Calculer un chemin et une durée. Les cinq fonctions suivantes en ont besoin.') };
const WITH_ROUTING: Item[] = [
  { id: 'navigation', label: tr('Turn-by-turn navigation', 'Navigation guidée'), text: tr('Follow the route with the voice', 'Suivre le trajet avec la voix') },
  { id: 'routeOptimization', label: tr('Rounds', 'Tournées'), text: tr('Put the stops in the best order, for one or several couriers', 'Ranger les arrêts dans le meilleur ordre, pour un ou plusieurs livreurs') },
  { id: 'matrix', label: tr('Distance table', 'Tableau des distances'), text: tr('Travel times between all the stops', 'Durées entre tous les arrêts') },
  { id: 'isochrone', label: tr('Travel time zones', 'Zones de temps de trajet'), text: tr('How far you can go in 5, 10 or 15 minutes', 'Jusqu\'où aller en 5, 10 ou 15 minutes') },
  { id: 'mapMatching', label: tr('GPS trace', 'Trace GPS'), text: tr('Put a recorded journey back on the roads', 'Remettre un parcours enregistré sur les routes') },
];
const OTHERS: Item[] = [
  { id: 'adminAreas', label: tr('Territory', 'Territoire'), text: tr('Regions, cercles, communes and neighborhoods', 'Régions, cercles, communes et quartiers') },
  { id: 'offlineMaps', label: tr('Offline', 'Hors ligne'), text: tr('Download a map to your device', 'Télécharger une carte sur son appareil') },
  { id: 'geofencing', label: 'Zones', text: tr('Tell which zone each point is in', 'Dire dans quelle zone se trouve chaque point') },
  { id: 'addressValidation', label: tr('Address validation', 'Vérification d\'adresse'), text: tr('Correct an address piece by piece', 'Corriger une adresse morceau par morceau') },
  { id: 'batchGeocoding', label: tr('Addresses in bulk', 'Adresses en lot'), text: tr('Find the position of a list of addresses', 'Trouver la position d\'une liste d\'adresses') },
  { id: 'staticMaps', label: tr('Map images', 'Images de carte'), text: tr('Create an image for a document', 'Créer une image pour un document') },
];

/** What visitors and applications may use. */
export function Functions() {
  const settings = useAsync(() => admin.settings(), []);
  const [features, setFeatures] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (settings.error) return <Failure text={settings.error} retry={settings.reload} />;
  const on = features ?? settings.data?.features;
  if (!on) return <Loading />;

  const change = async ({ id, label }: Item, value: boolean) => {
    setBusy(true);
    setError(null);
    setFeatures({ ...on, [id]: value });
    try {
      setFeatures((await admin.changeSettings({ features: { [id]: value } })).features);
      await loadService();
      toast(`${label} : ${value ? tr('on', 'en marche') : tr('off', 'éteint')}`);
    } catch (failure) {
      setFeatures(on);
      setError(settingsError(failure));
    }
    setBusy(false);
  };
  const line = (item: Item, blocked = false) => (
    <li key={item.id}>
      <Switch checked={on[item.id] && !blocked} disabled={busy || blocked} onChange={(value) => void change(item, value)}>
        {item.label}<span className="subtitle">{item.text}</span>
      </Switch>
    </li>
  );
  return (
    <>
      <p className="hint">{tr('What you turn off disappears from the site at once, and the service also refuses it to other applications. No data is erased.', 'Ce que vous éteignez disparaît tout de suite du site, et le service le refuse aussi aux autres applications. Aucune donnée n\'est effacée.')}</p>
      {error && <Failure text={error} />}
      <Section title={tr('On the roads', 'Sur les routes')}>
        <ul className="switches">
          {line(ROUTING)}
          {WITH_ROUTING.map((item) => line(item, !on.routing))}
        </ul>
      </Section>
      <Section title={tr('The rest', 'Le reste')}>
        <ul className="switches">{OTHERS.map((item) => line(item))}</ul>
      </Section>
      <p className="hint">{tr('The map, the search and the places always stay on: everything else relies on them.', 'La carte, la recherche et les lieux restent toujours en marche : tout le reste s\'appuie dessus.')}</p>
    </>
  );
}
