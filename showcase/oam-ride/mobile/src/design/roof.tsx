import { useEffect, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { Text } from './text';
import { useTheme } from './theme';

/** Le toit d'un taxi, la nuit, et son lumignon qui s'allume à l'ouverture. */
export function TaxiRoof() {
  const { colors, still } = useTheme();
  const { width: screen, height } = useWindowDimensions();
  // Sur un petit écran, le dessin cède la place aux trois boutons.
  const width = Math.min(screen, 460, height < 700 ? height * 0.4 : height);
  const [light] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) {
      light.setValue(1);
      return undefined;
    }
    // Un vieux tube : il hésite, puis il tient.
    const start = Animated.sequence([
      Animated.delay(350),
      Animated.timing(light, { toValue: 0.9, duration: 60, useNativeDriver: true }),
      Animated.timing(light, { toValue: 0.15, duration: 90, useNativeDriver: true }),
      Animated.delay(120),
      Animated.timing(light, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]);
    start.start();
    return () => start.stop();
  }, [light, still]);

  return (
    <View style={[styles.box, { width }]} accessible accessibilityRole="image" accessibilityLabel="Un taxi, lumignon allumé">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
        <Svg width="100%" height="100%" viewBox="0 0 360 250" preserveAspectRatio="xMidYMax slice">
          <Ellipse cx={180} cy={112} rx={170} ry={104} fill={colors.taxi} opacity={0.07} />
          <Ellipse cx={180} cy={112} rx={122} ry={74} fill={colors.taxi} opacity={0.1} />
        </Svg>
      </Animated.View>
      <Svg width="100%" height="100%" viewBox="0 0 360 250" preserveAspectRatio="xMidYMax slice">
        {/* Le toit et le pare-brise. */}
        <Path d="M40 250c10-52 42-88 74-92 40-5 92-5 132 0 32 4 64 40 74 92z" fill={colors.taxi} />
        <Path d="M76 250c10-36 28-60 48-64 34-6 78-6 112 0 20 4 38 28 48 64z" fill={colors.board} />
        <Path d="M96 250c9-28 20-44 34-48 8-2 18-3 28-4l-30 52z" fill={colors.boardRaised} />
        <Path d="M150 250l22-53h16l-22 53z" fill={colors.boardRaised} />
        {/* La bande à damier. */}
        <G>
          {Array.from({ length: 26 }, (_, index) => (
            <Rect
              key={index}
              x={115 + index * 5}
              y={index % 2 ? 171 : 166}
              width={5}
              height={5}
              fill={colors.board}
            />
          ))}
        </G>
        {/* Le socle du lumignon. */}
        <Path d="M116 150h128l6 9H110z" fill={colors.boardLine} />
        <Rect x={118} y={82} width={124} height={70} rx={13} fill={colors.board} stroke={colors.boardLine} strokeWidth={5} />
        <Circle cx={52} cy={36} r={1.6} fill={colors.boardMuted} />
        <Circle cx={308} cy={58} r={1.4} fill={colors.boardMuted} />
        <Circle cx={262} cy={22} r={1.8} fill={colors.boardMuted} />
        <Circle cx={96} cy={64} r={1.3} fill={colors.boardMuted} />
      </Svg>
      <View style={styles.sign} pointerEvents="none">
        <Animated.View style={[styles.glass, { backgroundColor: colors.taxi, opacity: light }]}>
          <Text as="title" tone="onTaxi" style={{ fontSize: width * 0.1, lineHeight: width * 0.115, letterSpacing: 2 }} maxFontSizeMultiplier={1}>
            TAXI
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Même forme que le dessin : le mot reste dans son cadre à toutes les largeurs.
  box: { alignSelf: 'center', aspectRatio: 360 / 250 },
  sign: { position: 'absolute', left: '34.2%', top: '34.4%', width: '31.6%', height: '24.8%' },
  glass: { flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
