import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from './theme';

const SQUARE = 7;

/**
 * La bande à damier des taxis. Pleine, elle décore ; avec `progress`, elle se
 * remplit à mesure que la course avance.
 */
export function Checker({
  progress,
  onBoard = false,
  label,
}: {
  progress?: number;
  onBoard?: boolean;
  label?: string;
}) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const columns = Math.floor(width / SQUARE);
  const done = progress === undefined ? columns : Math.round(columns * Math.min(1, Math.max(0, progress)));
  const on = onBoard ? colors.taxi : colors.text;
  const off = onBoard ? colors.boardLine : colors.line;

  return (
    <View
      accessible={progress !== undefined}
      aria-hidden={progress === undefined}
      accessibilityRole={progress === undefined ? undefined : 'progressbar'}
      accessibilityLabel={label}
      accessibilityValue={
        progress === undefined ? undefined : { min: 0, max: 100, now: Math.round(progress * 100) }
      }
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.band}
    >
      {[0, 1].map((line) => (
        <View key={line} style={styles.line}>
          {Array.from({ length: columns }, (_, column) => (
            <View
              key={column}
              style={[
                styles.square,
                (column + line) % 2 === 0 && { backgroundColor: column < done ? on : off },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { height: SQUARE * 2, overflow: 'hidden' },
  line: { flexDirection: 'row', height: SQUARE },
  square: { width: SQUARE, height: SQUARE },
});
