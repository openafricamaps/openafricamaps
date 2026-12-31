import {
  Activity,
  BookOpen,
  Globe,
  KeyRound,
  Languages,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
  LogOut,
  MapPin,
  Settings,
  SunMoon,
  ToggleRight,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { Logo } from '@/components/Logo';
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@/components/keyframery/menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/keyframery/sidebar';
import { ToastRegion } from '@/components/keyframery/toast';
import { changeLang, LANG, tr, type Lang } from '@/lib/i18n';
import { follow, hrefOf, useRoute } from '@/lib/route';
import { setAdminCode, useAdminCode } from '@/lib/session';
import { setTheme, useTheme, type Theme } from '@/lib/theme';
import { Countries } from '@/screens/Countries';
import { Features } from '@/screens/Features';
import { DataMap } from '@/screens/DataMap';
import { Jobs } from '@/screens/Jobs';
import { Keys } from '@/screens/Keys';
import { Overview } from '@/screens/Overview';
import { Places } from '@/screens/Places';
import { ServiceStatus } from '@/screens/ServiceStatus';
import { SettingsScreen } from '@/screens/Settings';
import { SignIn } from '@/screens/SignIn';

interface Screen {
  path: string;
  label: string;
  icon: LucideIcon;
  screen: ComponentType;
}
const GROUPS: Array<{ label: string; screens: Screen[] }> = [
  {
    label: tr('Service', 'Service'),
    screens: [
      { path: 'overview', label: tr('Overview', "Vue d'ensemble"), icon: LayoutDashboard, screen: Overview },
      { path: 'status', label: tr('Status', 'État du service'), icon: Activity, screen: ServiceStatus },
      { path: 'settings', label: tr('Settings', 'Réglages'), icon: Settings, screen: SettingsScreen },
    ],
  },
  {
    label: tr('Data', 'Données'),
    screens: [
      { path: 'countries', label: tr('Countries', 'Pays'), icon: Globe, screen: Countries },
      { path: 'map', label: tr('Map', 'Carte'), icon: MapIcon, screen: DataMap },
      { path: 'jobs', label: tr('Jobs', 'Travaux'), icon: ListChecks, screen: Jobs },
      { path: 'places', label: tr('My places', 'Mes lieux'), icon: MapPin, screen: Places },
    ],
  },
  {
    label: tr('Access', 'Accès'),
    screens: [
      { path: 'keys', label: tr('Access keys', "Clés d'accès"), icon: KeyRound, screen: Keys },
      { path: 'features', label: tr('Features', 'Fonctions'), icon: ToggleRight, screen: Features },
    ],
  },
];
const SCREENS = GROUPS.flatMap((group) => group.screens);

export function App() {
  const code = useAdminCode();
  return (
    <>
      {code ? <Shell /> : <SignIn />}
      <ToastRegion side="bottom" align="end" aria-label="Notifications" />
    </>
  );
}

function Shell() {
  const [path] = useRoute();
  const current = SCREENS.find((item) => item.path === path) ?? SCREENS[0];
  const Screen = current.screen;
  return (
    <SidebarProvider mobileBreakpoint={860} className="min-h-dvh">
      <Navigation current={current.path} />
      <SidebarInset className="min-w-0 flex-1 px-4 pt-4 pb-24 sm:px-8 sm:pt-8">
        <MobileBar />
        <Screen key={current.path} />
      </SidebarInset>
    </SidebarProvider>
  );
}

const MobileBar = () => (
  <div className="mb-4 hidden items-center gap-2 group-data-mobile/sidebar-provider:flex">
    <SidebarTrigger aria-label={tr('Open the menu', 'Ouvrir le menu')} />
    <Logo className="size-6" />
    <span className="text-[14px] font-semibold tracking-tight">OpenAfricaMaps</span>
  </div>
);

function Navigation({ current }: { current: string }) {
  const sidebar = useSidebar();
  return (
    <Sidebar aria-label="Administration" className="sticky top-0 h-dvh">
      <SidebarHeader>
        <Logo className="size-7 shrink-0" />
        <SidebarLabel className="min-w-0 flex-1">
          <span className="block truncate text-[14px] leading-4 font-semibold tracking-tight text-foreground">OpenAfricaMaps</span>
          <span className="block truncate text-[12px] leading-4 text-muted-foreground">Administration</span>
        </SidebarLabel>
      </SidebarHeader>
      <SidebarContent>
        {GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.screens.map(({ path, label, icon: Icon }) => (
                  <SidebarMenuItem key={path}>
                    <SidebarMenuButton
                      href={hrefOf(path)}
                      tooltip={label}
                      isActive={path === current}
                      onClick={(event: React.MouseEvent) => {
                        follow(event, path);
                        if (sidebar.isMobile) sidebar.setOpenMobile(false);
                      }}
                    >
                      <Icon />
                      {/* Taller than the component's own line, which cuts the accents of capitals. */}
                      <SidebarLabel className="leading-5!">{label}</SidebarLabel>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              href={GUIDE}
              tooltip={tr('Help', 'Aide')}
              onClick={(event: React.MouseEvent) => {
                event.preventDefault();
                window.open(GUIDE, '_blank', 'noreferrer');
              }}
            >
              <BookOpen />
              <SidebarLabel className="leading-5!">{tr('Help', 'Aide')}</SidebarLabel>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <Preferences />
      </SidebarFooter>
    </Sidebar>
  );
}

/** This space, explained in the documentation of the project. */
const GUIDE = `https://openafricamaps.vercel.app${LANG === 'fr' ? '/fr' : ''}/docs/admin`;

const THEMES: Record<Theme, string> = {
  system: tr('Like the device', "Comme l'appareil"),
  light: tr('Light', 'Clair'),
  dark: tr('Dark', 'Sombre'),
};
const LANGS: Record<Lang, string> = { en: 'English', fr: 'Français' };

function Preferences() {
  const theme = useTheme();
  return (
    <Menu>
      <MenuTrigger className="w-full justify-start">
        <SunMoon className="size-4" /> {tr('Display and session', 'Affichage et session')}
      </MenuTrigger>
      <MenuContent side="top" align="start" className="w-56">
        <MenuGroup>
          <MenuGroupLabel className="pl-2!">{tr('Theme', 'Thème')}</MenuGroupLabel>
          <MenuRadioGroup value={theme} onValueChange={(next) => setTheme(next as Theme)}>
            {Object.entries(THEMES).map(([id, label]) => (
              <MenuRadioItem key={id} value={id}>
                <MenuItemIndicator />
                {label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel className="pl-2!">
            <Languages className="mr-1.5 inline size-3.5" />
            {tr('Language', 'Langue')}
          </MenuGroupLabel>
          <MenuRadioGroup value={LANG} onValueChange={(next) => changeLang(next as Lang)}>
            {Object.entries(LANGS).map(([id, label]) => (
              <MenuRadioItem key={id} value={id}>
                <MenuItemIndicator />
                {label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuItem value="leave" onSelect={() => setAdminCode('')}>
          <MenuItemIcon>
            <LogOut />
          </MenuItemIcon>
          {tr('Leave the administration', "Quitter l'administration")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
