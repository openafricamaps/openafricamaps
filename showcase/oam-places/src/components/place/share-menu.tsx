'use client';

import { Link2, MessageCircle, Share2, Smartphone } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuTrigger } from '@/components/keyframery/menu';
import { toast } from '@/components/keyframery/toast';
import { buttonStyles } from '@/components/ui/button-styles';

const row = 'min-h-10 text-[0.9375rem]';
const never = () => () => {};

export function ShareMenu({ title, text, url }: { title: string; text: string; url: string }) {
  const canShare = useSyncExternalStore(
    never,
    () => typeof navigator.share === 'function',
    () => false,
  );
  const act = async (value: string) => {
    if (value === 'copier') {
      try {
        await navigator.clipboard.writeText(url);
        toast('Lien copié', { type: 'success' });
      } catch {
        toast('Copie refusée par le navigateur', { description: url, type: 'warning' });
      }
    }
    if (value === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${title}\n${text}\n${url}`)}`, '_blank', 'noopener');
    }
    if (value === 'autres') {
      // La personne peut refermer la feuille de partage : ce n'est pas une erreur.
      await navigator.share({ title, text, url }).catch(() => undefined);
    }
  };
  return (
    <Menu onAction={act}>
      <MenuTrigger
        className={buttonStyles({ look: 'outline' }, 'bg-none shadow-none! dark:bg-transparent dark:bg-none dark:shadow-none!')}
      >
        <Share2 aria-hidden />
        Partager
      </MenuTrigger>
      <MenuContent className="min-w-56 rounded-md">
        <MenuItem value="whatsapp" className={row}>
          <MenuItemIcon>
            <MessageCircle aria-hidden />
          </MenuItemIcon>
          Envoyer sur WhatsApp
        </MenuItem>
        <MenuItem value="copier" className={row}>
          <MenuItemIcon>
            <Link2 aria-hidden />
          </MenuItemIcon>
          Copier le lien
        </MenuItem>
        {canShare && (
          <MenuItem value="autres" className={row}>
            <MenuItemIcon>
              <Smartphone aria-hidden />
            </MenuItemIcon>
            Autres applications
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}
