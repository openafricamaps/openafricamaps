import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import {
  ChevronDown, ChevronUp, CloudDownload, Ellipsis, Hexagon, LibraryBig, MapPinned, Route, Settings2, ShieldCheck, Waypoints, Wrench,
  type LucideIcon,
} from 'lucide-react';
import { ScreenGuard } from './components/ScreenGuard';
import { ScreenLink } from './components/ScreenLink';
import { Toast } from './components/toast';
import { IconButton, Loading, Notice, Page } from './components/ui';
import { keepOffline } from './lib/keep-offline';
import { openedPack } from './lib/offline';
import { screenLabel } from './lib/labels';
import { followOldAddresses, useRoute } from './lib/route';
import { loadService, screenIsOn, service } from './lib/service';
import { useDark, useThemeOnPage } from './lib/theme';
import { MapView } from './map/MapView';
import { Marks } from './map/Marks';
import { Explorer } from './screens/Explorer';
import { LANG, tr } from './lib/i18n';
import { screenOf, titleOf, type ScreenPath } from './pages';

const screen = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] }));

const LOAD = {
  Trip: () => import('./screens/Trip'),
  Guidance: () => import('./screens/Guidance'),
  Tour: () => import('./screens/Tour'),
  Zones: () => import('./screens/Zones'),
  Territory: () => import('./screens/Territory'),
  Tools: () => import('./screens/tools/Tools'),
  Offline: () => import('./screens/Offline'),
  Admin: () => import('./screens/admin/Admin'),
  Preferences: () => import('./screens/Preferences'),
  More: () => import('./screens/More'),
};
const Trip = screen(LOAD.Trip, 'Trip');
const Guidance = screen(LOAD.Guidance, 'Guidance');
const Tour = screen(LOAD.Tour, 'Tour');
const Zones = screen(LOAD.Zones, 'Zones');
const Territory = screen(LOAD.Territory, 'Territory');
const Tools = screen(LOAD.Tools, 'Tools');
const Offline = screen(LOAD.Offline, 'Offline');
const Admin = screen(LOAD.Admin, 'Admin');
const Preferences = screen(LOAD.Preferences, 'Preferences');
const More = screen(LOAD.More, 'More');

interface Entry {
  id: ScreenPath;
  icon: LucideIcon;
  screen: ComponentType;
  /** Shown in the bottom bar of a phone. */
  phone?: boolean;
}

export const ENTRIES: Entry[] = [
  { id: 'explorer', icon: MapPinned, screen: Explorer, phone: true },
  { id: 'trajet', icon: Route, screen: Trip, phone: true },
  { id: 'tournee', icon: Waypoints, screen: Tour, phone: true },
  { id: 'zones', icon: Hexagon, screen: Zones, phone: true },
  { id: 'territoire', icon: LibraryBig, screen: Territory },
  { id: 'outils', icon: Wrench, screen: Tools },
  { id: 'hors-ligne', icon: CloudDownload, screen: Offline },
  { id: 'admin', icon: ShieldCheck, screen: Admin },
  { id: 'reglages', icon: Settings2, screen: Preferences },
];

function Unknown() {
  return (
    <Page title={tr('Page not found', 'Page introuvable')}>
      <Notice>{tr('This screen does not exist.', 'Cet écran n\'existe pas.')} <ScreenLink className="link" to="/explorer">{tr('Back to the map', 'Revenir à la carte')}</ScreenLink></Notice>
    </Page>
  );
}

export function App() {
  const { parts } = useRoute();
  const path = screenOf(parts);
  const [mapReady, setMapReady] = useState(false);
  const [sheet, setSheet] = useState<'half' | 'full' | 'low'>('half');
  useThemeOnPage(useDark());
  useEffect(followOldAddresses, []);
  // The server gives the title of the first page only.
  useEffect(() => { if (path) document.title = titleOf(path, LANG); }, [path]);

  const current = service.use();
  const packOpened = openedPack.use() !== null;
  // An opened download must stay reachable, to be closed.
  const isOn = (screenId: string) => screenIsOn(screenId, current) || (screenId === 'hors-ligne' && packOpened);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void loadService(); };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  useEffect(() => {
    if (mapReady) keepOffline(Object.values(LOAD));
  }, [mapReady]);

  const id = parts[0] ?? 'explorer';
  const entry = ENTRIES.find((item) => item.id === id);
  const guiding = id === 'navigation';
  const Screen = guiding ? Guidance : id === 'plus' ? More : (entry?.screen ?? Explorer);
  const onPhoneBar = entry?.phone ?? guiding;

  return (
    <div className={`app sheet-${guiding ? 'guidance' : sheet}`}>
      <a className="skip" href="#panel" onClick={(event) => { event.preventDefault(); document.getElementById('panel')?.focus(); }}>
        {tr('Skip to content', 'Aller au contenu')}
      </a>
      <nav className="rail" aria-label={tr('Main menu', 'Navigation principale')}>
        <img src="/symbole.svg" alt="OpenAfricaMaps" width={40} height={40} className="logo logo-light" />
        <img src="/symbole-sombre.svg" alt="OpenAfricaMaps" width={40} height={40} className="logo logo-dark" />
        {ENTRIES.filter((item) => isOn(item.id)).map(({ id: target, icon: Icon, phone }) => (
          <ScreenLink key={target} to={`/${target}`} aria-current={target === id ? 'page' : undefined} className={phone ? '' : 'desktop-only'}>
            <Icon size={22} aria-hidden />
            <span>{screenLabel(target)}</span>
          </ScreenLink>
        ))}
        <ScreenLink to="/plus" aria-current={onPhoneBar ? undefined : 'page'} className="phone-only">
          <Ellipsis size={22} aria-hidden />
          <span>{screenLabel('plus')}</span>
        </ScreenLink>
      </nav>
      <main className="panel" id="panel" tabIndex={-1}>
        {!guiding && (
          <div className="sheet-handle phone-only">
            <IconButton label={tr('Shrink the panel', 'Réduire le panneau')} disabled={sheet === 'low'} onClick={() => setSheet(sheet === 'full' ? 'half' : 'low')}>
              <ChevronDown size={20} />
            </IconButton>
            <IconButton label={tr('Enlarge the panel', 'Agrandir le panneau')} disabled={sheet === 'full'} onClick={() => setSheet(sheet === 'low' ? 'half' : 'full')}>
              <ChevronUp size={20} />
            </IconButton>
          </div>
        )}
        {mapReady && (
          <ScreenGuard key={id}>
            <Suspense fallback={<Loading />}>
              {!path ? <Unknown /> : isOn(id) ? <Screen /> : <Page title={screenLabel(path)}><Notice>{tr('This feature is turned off on this service.', 'Cette fonction est éteinte sur ce service.')}</Notice></Page>}
            </Suspense>
          </ScreenGuard>
        )}
      </main>
      <MapView onReady={() => setMapReady(true)} />
      {mapReady && <Marks />}
      <Toast />
    </div>
  );
}
