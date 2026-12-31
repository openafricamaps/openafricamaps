import { useState } from 'react';
import { done, failed, Failure, Loading, Page, Panel, Toggle } from '@/components/ui';
import { api } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { FEATURES } from '@/lib/labels';
import { useAsync } from '@/lib/use-async';

const TEXTS: Record<string, string> = {
  routing: tr('Compute a path and a travel time. The other features of this group need it.', 'Calculer un chemin et une durée. Les autres fonctions de ce groupe en ont besoin.'),
  navigation: tr('Follow the route with the voice.', 'Suivre le trajet avec la voix.'),
  routeOptimization: tr('Put the stops in the best order, for one or several couriers.', 'Ranger les arrêts dans le meilleur ordre, pour un ou plusieurs livreurs.'),
  matrix: tr('Travel times between all the stops.', 'Durées entre tous les arrêts.'),
  isochrone: tr('How far one can go in a given time.', "Jusqu'où aller en un temps donné."),
  mapMatching: tr('Put a recorded journey back on the roads.', 'Remettre un parcours enregistré sur les routes.'),
  adminAreas: tr('Regions, communes, neighborhoods and other areas of each country.', 'Régions, communes, quartiers et autres territoires de chaque pays.'),
  offlineMaps: tr('Download a map to a device.', 'Télécharger une carte sur un appareil.'),
  geofencing: tr('Tell which zone each point is in.', 'Dire dans quelle zone se trouve chaque point.'),
  addressValidation: tr('Correct an address piece by piece.', 'Corriger une adresse morceau par morceau.'),
  batchGeocoding: tr('Find the positions of a list of addresses.', "Trouver la position d'une liste d'adresses."),
  staticMaps: tr('Create an image for a document.', 'Créer une image pour un document.'),
};
const ON_ROADS = ['navigation', 'routeOptimization', 'matrix', 'isochrone', 'mapMatching'];

/** What the applications and the visitors may use. */
export function Features() {
  const settings = useAsync(() => api.settings(), []);
  const [changed, setChanged] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const on = changed ?? settings.data?.features;

  const change = async (id: string, value: boolean) => {
    setBusy(true);
    setChanged({ ...on, [id]: value });
    try {
      setChanged((await api.changeSettings({ features: { [id]: value } })).features);
      done(tr(`${FEATURES[id] ?? id}: ${value ? 'on' : 'off'}`, `${FEATURES[id] ?? id} : ${value ? 'en marche' : 'éteint'}`));
    } catch (error) {
      setChanged(on ?? null);
      failed(error);
    }
    setBusy(false);
  };
  const list = (ids: string[], blocked = false) => (
    <div className="divide-y divide-border border-t border-border">
      {ids.map((id) => {
        const off = blocked && id !== 'routing';
        return (
          <div key={id} className="px-5 py-3.5">
            <Toggle label={FEATURES[id] ?? id} text={TEXTS[id]} checked={Boolean(on?.[id]) && !off} disabled={busy || off} onChange={(value) => void change(id, value)} />
          </div>
        );
      })}
    </div>
  );
  const others = Object.keys(on ?? {}).filter((id) => id !== 'routing' && !ON_ROADS.includes(id));

  return (
    <Page title={tr('Features', 'Fonctions')} text={tr('What you turn off is refused to every application at once, and disappears from the site. No data is erased.', "Ce que vous éteignez est refusé tout de suite à toutes les applications, et disparaît du site. Aucune donnée n'est effacée.")}>
      {settings.error && <Failure text={settings.error} retry={settings.reload} />}
      {!on && settings.loading && <Panel flush><Loading lines={6} /></Panel>}
      {on && (
        <>
          <Panel title={tr('On the roads', 'Sur les routes')} flush>{list(['routing', ...ON_ROADS.filter((id) => id in on)], !on.routing)}</Panel>
          <Panel title={tr('Everything else', 'Le reste')} flush>{list(others)}</Panel>
          <p className="text-[13px] text-muted-foreground">
            {tr('The map, the search and the places always stay on: everything else relies on them.', "La carte, la recherche et les lieux restent toujours en marche : tout le reste s'appuie dessus.")}
          </p>
        </>
      )}
    </Page>
  );
}
