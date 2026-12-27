import type { Point } from '@contract';
import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Notice } from '@/design/feedback';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { messageOf } from '@/lib/api';
import { describe } from '@/lib/queries';
import { Pin, PIN } from '@/map/marks';
import { useTrip, type EndName } from '@/state/trip';

/** L'épingle ne bouge pas : c'est la carte qui passe dessous. */
export function Crosshair({ end }: { end: EndName }) {
  const colors = useColors();
  return (
    <View style={styles.center} pointerEvents="none">
      <View style={styles.pin}>
        <Pin end={end} />
      </View>
      <View style={[styles.dot, { backgroundColor: colors.routeEdge }]} />
    </View>
  );
}

export function PlacingSheet({
  end,
  center,
  onHeight,
}: {
  end: EndName;
  center: () => Promise<Point | null> | null;
  onHeight: (height: number) => void;
}) {
  const set = useTrip((trip) => trip.set);
  const choose = useMutation({
    mutationFn: async () => {
      const point = await center();
      if (!point) throw new Error('La carte n’est pas prête');
      // Le nom vient du serveur. S'il ne répond pas, le point suffit pour partir.
      const place = await describe(point).catch(() => null);
      set(end, { ...point, name: null, landmark: place?.landmark ?? null, plusCode: place?.plusCode ?? null });
    },
  });
  return (
    <Sheet
      onHeight={onHeight}
      collapsible={false}
      lamp={{ state: 'on', label: end === 'pickup' ? 'Départ' : 'Arrivée' }}
      board={
        <Button
          label={end === 'pickup' ? 'Partir d’ici' : 'Aller ici'}
          busy={choose.isPending}
          onPress={() => choose.mutate()}
          testID="poser"
        />
      }
    >
      <Text as="title">{end === 'pickup' ? 'D’où partez-vous ?' : 'Montrez-nous l’endroit'}</Text>
      <Text tone="muted">
        Glissez la carte sous l’épingle, ou touchez l’endroit. Soyez précis : le chauffeur viendra
        exactement là.
      </Text>
      {choose.isError && <Notice tone="danger">{messageOf(choose.error)}</Notice>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pin: { position: 'absolute', top: '50%', marginTop: -PIN.height + 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
