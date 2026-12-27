import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/design/button';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { ConnectionNotice } from './connection';

/**
 * L'écran de l'application : la carte, et la feuille qui guide l'action.
 *
 * La carte s'arrête où commence la feuille. Son milieu est donc toujours le
 * milieu de ce que l'on voit, sans marge à calculer pour chaque cadrage.
 */
export function Stage({
  map,
  sheet,
  top,
  onRecenter,
}: {
  map: ReactNode;
  sheet: (onHeight: (height: number) => void) => ReactNode;
  top?: ReactNode;
  /** Présent quand la personne a déplacé la carte. */
  onRecenter?: (() => void) | null;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [bottom, setBottom] = useState(260);
  const measure = useCallback((height: number) => setBottom(Math.max(0, height - radius.sheet)), []);

  return (
    <View style={[styles.stage, { backgroundColor: colors.canvas }]}>
      <View style={[styles.map, { bottom }]}>{map}</View>
      {onRecenter && (
        <View style={[styles.recenter, { bottom: bottom + radius.sheet + 52 }]}>
          <IconButton icon="locate" label="Recentrer la carte" onPress={onRecenter} />
        </View>
      )}
      <View style={[styles.top, { paddingTop: insets.top + space.md }]} pointerEvents="box-none">
        {top}
        <ConnectionNotice />
      </View>
      {sheet(measure)}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  map: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  recenter: { position: 'absolute', right: space.lg },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.lg, gap: space.sm },
});
