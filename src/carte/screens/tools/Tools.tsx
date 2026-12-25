import { Activity, Braces, Image, ListChecks, Satellite } from 'lucide-react';
import { Notice, Page } from '../../components/ui';
import { go, useRoute } from '../../lib/route';
import { screenIsOn, service } from '../../lib/service';
import { LinkList } from '../More';
import { Batch } from './Batch';
import { Developers } from './Developers';
import { Picture } from './Picture';
import { ServiceStatus } from './ServiceStatus';
import { Trace } from './Trace';

const TOOLS = {
  adresses: Batch, trace: Trace, image: Picture, developpeurs: Developers, etat: ServiceStatus,
};
const LINKS = [
  { to: 'outils/adresses', label: 'Adresses en lot', text: "Trouver la position d'une liste d'adresses, ou l'inverse", icon: ListChecks },
  { to: 'outils/trace', label: 'Trace GPS', text: 'Remettre un parcours enregistré sur les routes', icon: Satellite },
  { to: 'outils/image', label: 'Image de carte', text: 'Créer une image pour un document ou un message', icon: Image },
  { to: 'outils/developpeurs', label: 'Pour développeurs', text: 'Adresses des cartes, passage depuis Google Maps et Mapbox', icon: Braces },
  { to: 'outils/etat', label: 'État du service', text: 'Ce qui fonctionne et ce que le service sait faire', icon: Activity },
];

export function Tools() {
  const { parts } = useRoute();
  const Tool = TOOLS[parts[1] as keyof typeof TOOLS];
  const isOn = screenIsOn(`outils/${parts[1]}`, service.use());
  if (!isOn) return <Page title="Outils" back={() => go('/outils')}><Notice>Cette fonction est éteinte sur ce service.</Notice></Page>;
  if (Tool) return <Tool back={() => go('/outils')} />;
  return (
    <Page title="Outils">
      <LinkList links={LINKS} />
    </Page>
  );
}
