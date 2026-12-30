import { Activity, Braces, Image, ListChecks, Satellite } from 'lucide-react';
import { Notice, Page } from '../../components/ui';
import { go, useRoute } from '../../lib/route';
import { screenIsOn, service } from '../../lib/service';
import { LinkList, type ScreenLinks } from '../More';
import { Batch } from './Batch';
import { Developers } from './Developers';
import { Picture } from './Picture';
import { ServiceStatus } from './ServiceStatus';
import { Trace } from './Trace';
import { tr } from '../../lib/i18n';

const TOOLS = {
  adresses: Batch, trace: Trace, image: Picture, developpeurs: Developers, etat: ServiceStatus,
};
const LINKS: ScreenLinks = [
  { to: 'outils/adresses', text: tr('Find the position of a list of addresses, or the other way round', 'Trouver la position d\'une liste d\'adresses, ou l\'inverse'), icon: ListChecks },
  { to: 'outils/trace', text: tr('Put a recorded journey back on the roads', 'Remettre un parcours enregistré sur les routes'), icon: Satellite },
  { to: 'outils/image', text: tr('Create an image for a document or a message', 'Créer une image pour un document ou un message'), icon: Image },
  { to: 'outils/developpeurs', text: tr('Addresses of the maps, moving from Google Maps and Mapbox', 'Adresses des cartes, passage depuis Google Maps et Mapbox'), icon: Braces },
  { to: 'outils/etat', text: tr('What works and what the service can do', 'Ce qui fonctionne et ce que le service sait faire'), icon: Activity },
];

export function Tools() {
  const { parts } = useRoute();
  const Tool = TOOLS[parts[1] as keyof typeof TOOLS];
  const isOn = screenIsOn(`outils/${parts[1]}`, service.use());
  if (!isOn) return <Page title={tr('Tools', 'Outils')} back={() => go('/outils')}><Notice>{tr('This feature is turned off on this service.', 'Cette fonction est éteinte sur ce service.')}</Notice></Page>;
  if (Tool) return <Tool back={() => go('/outils')} />;
  return (
    <Page title={tr('Tools', 'Outils')}>
      <LinkList links={LINKS} />
    </Page>
  );
}
