import { useState } from 'react';
import { Failure, Loading, Section, Switch, toast } from '../../components/ui';
import { admin, settingsError } from '../../lib/admin';
import { loadService } from '../../lib/service';
import { useAsync } from '../../lib/useAsync';

interface Item { id: string; label: string; text: string }
const ROUTING: Item = { id: 'routing', label: 'Trajets', text: 'Calculer un chemin et une durée. Les cinq fonctions suivantes en ont besoin.' };
const WITH_ROUTING: Item[] = [
  { id: 'navigation', label: 'Navigation guidée', text: 'Suivre le trajet avec la voix' },
  { id: 'routeOptimization', label: 'Tournées', text: 'Ranger les arrêts dans le meilleur ordre, pour un ou plusieurs livreurs' },
  { id: 'matrix', label: 'Tableau des distances', text: 'Durées entre tous les arrêts' },
  { id: 'isochrone', label: 'Zones de temps de trajet', text: "Jusqu'où aller en 5, 10 ou 15 minutes" },
  { id: 'mapMatching', label: 'Trace GPS', text: 'Remettre un parcours enregistré sur les routes' },
];
const OTHERS: Item[] = [
  { id: 'adminAreas', label: 'Territoire', text: 'Régions, cercles, communes et quartiers' },
  { id: 'offlineMaps', label: 'Hors ligne', text: 'Télécharger une carte sur son appareil' },
  { id: 'geofencing', label: 'Zones', text: 'Dire dans quelle zone se trouve chaque point' },
  { id: 'addressValidation', label: "Vérification d'adresse", text: 'Corriger une adresse morceau par morceau' },
  { id: 'batchGeocoding', label: 'Adresses en lot', text: "Trouver la position d'une liste d'adresses" },
  { id: 'staticMaps', label: 'Images de carte', text: 'Créer une image pour un document' },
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
      toast(`${label} : ${value ? 'en marche' : 'éteint'}`);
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
      <p className="hint">Ce que vous éteignez disparaît tout de suite du site, et le service le refuse aussi aux autres applications. Aucune donnée n'est effacée.</p>
      {error && <Failure text={error} />}
      <Section title="Sur les routes">
        <ul className="switches">
          {line(ROUTING)}
          {WITH_ROUTING.map((item) => line(item, !on.routing))}
        </ul>
      </Section>
      <Section title="Le reste">
        <ul className="switches">{OTHERS.map((item) => line(item))}</ul>
      </Section>
      <p className="hint">La carte, la recherche et les lieux restent toujours en marche : tout le reste s'appuie dessus.</p>
    </>
  );
}
