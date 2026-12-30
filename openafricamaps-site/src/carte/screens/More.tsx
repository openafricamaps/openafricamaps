import { CloudDownload, LibraryBig, Settings2, ShieldCheck, Wrench, type LucideIcon } from 'lucide-react';
import { Page } from '../components/ui';
import { screenIsOn, service } from '../lib/service';
import { tr } from '../lib/i18n';
import { screenLabel } from '../lib/labels';
import { ScreenLink } from '../components/ScreenLink';
import type { ScreenPath } from '../pages';

export type ScreenLinks = Array<{ to: ScreenPath; text: string; icon: LucideIcon }>;

const LINKS: ScreenLinks = [
  { to: 'territoire', text: tr('Regions, cercles, cities and neighborhoods', 'Régions, cercles, villes et quartiers'), icon: LibraryBig },
  { to: 'outils', text: tr('Addresses in bulk, GPS traces, map images', 'Adresses en lot, traces GPS, images de carte'), icon: Wrench },
  { to: 'hors-ligne', text: tr('Download a map to this device', 'Télécharger une carte sur cet appareil'), icon: CloudDownload },
  { to: 'admin', text: tr('Countries, keys, jobs and places of the service', 'Pays, clés, travaux et lieux du service'), icon: ShieldCheck },
  { to: 'reglages', text: tr('Theme, language and access key', 'Thème, langue et clé d\'accès'), icon: Settings2 },
];

export function More() {
  return (
    <Page title={tr('More', 'Plus')}>
      <LinkList links={LINKS} />
    </Page>
  );
}

/** Leaves out what the operator switched off. */
export function LinkList({ links }: { links: ScreenLinks }) {
  const current = service.use();
  return (
    <ul className="list">
      {links.filter(({ to }) => screenIsOn(to, current)).map(({ to, text, icon: Icon }) => (
        <li key={to}>
          <ScreenLink className="found" to={`/${to}`}>
            <span className="found-icon" aria-hidden><Icon size={18} /></span>
            <span className="grow">
              <span className="title">{screenLabel(to)}</span>
              <span className="subtitle">{text}</span>
            </span>
          </ScreenLink>
        </li>
      ))}
    </ul>
  );
}
