import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { useTheme } from './theme';
import { motion } from './tokens';

/** Au plus bas du clignotement, l'encre se lit encore sur le jaune (5:1). */
const DIM = 0.65;

/** `on` : libre. `off` : occupé ou éteint. `calling` : il clignote, on cherche. */
export type LampState = 'on' | 'off' | 'calling';

/**
 * Le lumignon du toit. C'est la signature de l'application : allumé, le taxi est
 * libre ; éteint, il est pris. Il est posé sur le bord de chaque feuille et dit
 * où en est la course, avec des mots autant qu'avec la couleur.
 */
export function Lamp({ state, label }: { state: LampState; label: string }) {
  const { colors, still } = useTheme();
  const [light] = useState(() => new Animated.Value(state === 'off' ? 0 : 1));

  useEffect(() => {
    if (state !== 'calling' || still) {
      const turn = Animated.timing(light, {
        toValue: state === 'off' ? 0 : 1,
        duration: still ? 0 : motion.normal,
        useNativeDriver: true,
      });
      turn.start();
      return () => turn.stop();
    }
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(light, { toValue: DIM, duration: 620, useNativeDriver: true }),
        Animated.timing(light, { toValue: 1, duration: 620, useNativeDriver: true }),
      ]),
    );
    blink.start();
    return () => blink.stop();
  }, [state, still, light]);

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={styles.box}
    >
      <View style={[styles.lamp, { backgroundColor: colors.board, borderColor: colors.board }]}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.glass, { backgroundColor: colors.taxi, opacity: light }]}
        />
        <Text as="sign" tone={state === 'off' ? 'taxi' : 'onTaxi'} style={styles.label} numberOfLines={1}>
          {label.toLocaleUpperCase('fr')}
        </Text>
      </View>
      <View style={[styles.foot, { backgroundColor: colors.board }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'flex-start', alignItems: 'center' },
  lamp: {
    borderWidth: 3,
    borderBottomWidth: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    overflow: 'hidden',
    minHeight: 34,
    justifyContent: 'center',
  },
  glass: { borderTopLeftRadius: 9, borderTopRightRadius: 9 },
  label: { paddingHorizontal: 16, paddingVertical: 5 },
  foot: { height: 6, alignSelf: 'stretch', marginHorizontal: -6, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
});
