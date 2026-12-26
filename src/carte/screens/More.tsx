import { CloudDownload, LibraryBig, Settings2, ShieldCheck, Wrench } from 'lucide-react';
import { Page } from '../components/ui';
import { screenIsOn, service } from '../lib/service';
import { tr } from '../lib/i18n';

const LINKS = [
  { to: 'territoire', label: tr('Territory', 'Territoire'), text: tr('Regions, cercles, cities and neighborhoods', 'Régions, cercles, villes et quartiers'), icon: LibraryBig },
  { to: 'outils', label: tr('Tools', 'Outils'), text: tr('Addresses in bulk, GPS traces, map images', 'Adresses en lot, traces GPS, images de carte'), icon: Wrench },
  { to: 'hors-ligne', label: tr('Offline', 'Hors ligne'), text: tr('Download a map to this device', 'Télécharger une carte sur cet appareil'), icon: CloudDownload },
  { to: 'admin', label: 'Administration', text: tr('Countries, keys, jobs and places of the service', 'Pays, clés, travaux et lieux du service'), icon: ShieldCheck },
  { to: 'reglages', label: tr('Settings', 'Réglages'), text: tr('Theme, language and access key', 'Thème, langue et clé d\'accès'), icon: Settings2 },
];

export function More() {
  return (
    <Page title={tr('More', 'Plus')}>
      <LinkList links={LINKS} />
    </Page>
  );
}

/** Leaves out what the operator switched off. */
export function LinkList({ links }: { links: typeof LINKS }) {
  const current = service.use();
  return (
    <ul className="list">
      {links.filter(({ to }) => screenIsOn(to, current)).map(({ to, label, text, icon: Icon }) => (
        <li key={to}>
          <a className="found" href={`#/${to}`}>
            <span className="found-icon" aria-hidden><Icon size={18} /></span>
            <span className="grow">
              <span className="title">{label}</span>
              <span className="subtitle">{text}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
