import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '@/design/icon';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { useLive } from '@/lib/live';
import { useTrack } from '@/lib/track';
import { useMapTrouble } from '@/map/trouble';
import { useUser } from '@/state/session';

/** Une coupure de deux secondes n'inquiète personne. Au-delà, on le dit. */
const PATIENCE_MS = 3_000;

export function useDisconnected(): boolean {
  const { connected, since } = useLive();
  /** Le début de la coupure qui dure depuis trop longtemps. */
  const [late, setLate] = useState(0);
  useEffect(() => {
    if (connected) return undefined;
    const timer = setTimeout(() => setLate(since), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [connected, since]);
  return !connected && late === since;
}

/** Ce qui manque autour de l'application : le réseau, ou le service de cartes. */
export function ConnectionNotice() {
  const colors = useColors();
  const driver = useUser()?.role === 'driver';
  const waiting = useTrack((track) => track.waiting);
  const disconnected = useDisconnected();
  const mapLate = useMapTrouble((trouble) => trouble.late);
  if (!disconnected && !mapLate) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, { backgroundColor: colors.board }]}
    >
      <Icon name={disconnected ? 'network' : 'map'} size={22} color={colors.taxi} />
      <View style={styles.text}>
        <Text as="label" tone="onBoard">
          {disconnected ? 'Pas de réseau' : 'La carte ne s’affiche pas'}
        </Text>
        <Text as="small" tone="boardMuted">
          {!disconnected
            ? 'Le service de cartes ne répond pas. Le reste de l’application marche.'
            : driver && waiting > 0
              ? 'Continuez : votre trajet est gardé et partira au retour du réseau.'
              : 'On se reconnecte tout seul. Votre course continue.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.control,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  text: { flex: 1 },
});
