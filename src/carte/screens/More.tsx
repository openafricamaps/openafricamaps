import { CloudDownload, LibraryBig, Settings2, ShieldCheck, Wrench } from 'lucide-react';
import { Page } from '../components/ui';
import { screenIsOn, service } from '../lib/service';

const LINKS = [
  { to: 'territoire', label: 'Territoire', text: 'Régions, cercles, villes et quartiers', icon: LibraryBig },
  { to: 'outils', label: 'Outils', text: 'Adresses en lot, traces GPS, images de carte', icon: Wrench },
  { to: 'hors-ligne', label: 'Hors ligne', text: 'Télécharger une carte sur cet appareil', icon: CloudDownload },
  { to: 'admin', label: 'Administration', text: 'Pays, clés, travaux et lieux du service', icon: ShieldCheck },
  { to: 'reglages', label: 'Réglages', text: "Thème, langue et clé d'accès", icon: Settings2 },
];

export function More() {
  return (
    <Page title="Plus">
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
