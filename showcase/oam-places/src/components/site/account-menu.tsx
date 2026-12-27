'use client';

import { ClipboardList, LogIn, LogOut, Monitor, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  MenuContent,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@/components/keyframery/menu';
import { buttonStyles } from '@/components/ui/button-styles';
import { can, type Role } from '@/domain/roles';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { setTheme, useThemeChoice } from './use-theme';

const row = 'min-h-10 text-[0.9375rem]';

/** Compte et apparence. */
export function AccountMenu({
  viewer,
  className,
}: {
  viewer: { name: string; role: Role } | null;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const theme = useThemeChoice();

  const act = async (value: string) => {
    if (value === 'connexion') router.push(`/connexion?retour=${encodeURIComponent(pathname)}`);
    if (value === 'contributions') router.push('/mes-contributions');
    if (value === 'admin') router.push('/admin');
    if (value === 'deconnexion') {
      await authClient.signOut();
      router.push('/');
      router.refresh();
    }
  };

  return (
    <Menu onAction={act}>
      <MenuTrigger
        aria-label={viewer ? `Compte de ${viewer.name}` : 'Compte et apparence'}
        className={buttonStyles(
          { look: 'quiet', size: 'icon' },
          cn('bg-none shadow-none! dark:bg-transparent dark:bg-none dark:shadow-none!', className),
        )}
      >
        <UserRound aria-hidden />
      </MenuTrigger>
      <MenuContent align="end" className="min-w-60 rounded-md">
        {viewer ? (
          <>
            <MenuGroupLabel className="text-[0.8125rem]">{viewer.name}</MenuGroupLabel>
            <MenuItem value="contributions" className={row}>
              <MenuItemIcon>
                <ClipboardList aria-hidden />
              </MenuItemIcon>
              Mes contributions
            </MenuItem>
            {can(viewer.role, 'moderate') && (
              <MenuItem value="admin" className={row}>
                <MenuItemIcon>
                  <ShieldCheck aria-hidden />
                </MenuItemIcon>
                Administration
              </MenuItem>
            )}
            <MenuItem value="deconnexion" className={row}>
              <MenuItemIcon>
                <LogOut aria-hidden />
              </MenuItemIcon>
              Se déconnecter
            </MenuItem>
          </>
        ) : (
          <MenuItem value="connexion" className={row}>
            <MenuItemIcon>
              <LogIn aria-hidden />
            </MenuItemIcon>
            Se connecter
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuGroupLabel className="text-[0.8125rem]">Apparence</MenuGroupLabel>
        <MenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as typeof theme)}>
          {(
            [
              ['system', 'Comme l’appareil', Monitor],
              ['light', 'Claire', Sun],
              ['dark', 'Sombre', Moon],
            ] as const
          ).map(([value, label, Icon]) => (
            <MenuRadioItem key={value} value={value} className={row}>
              <MenuItemIcon>
                <Icon aria-hidden />
              </MenuItemIcon>
              {label}
              <MenuItemIndicator />
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
