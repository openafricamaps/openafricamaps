import { useTheme } from '@/design/theme';
import { offlineStyle, useOffline } from '@/lib/offline';
import { useDisconnected } from './connection';

/** La carte de Bamako gardée dans le téléphone, dès que le réseau manque. */
export function useSavedStyle(): string | null {
  const { dark } = useTheme();
  const area = useOffline((offline) => offline.area);
  const disconnected = useDisconnected();
  return disconnected ? offlineStyle(area, dark) : null;
}
