import { StyleSheet, View } from 'react-native';
import { francs } from '@/lib/format';
import { Text } from './text';

/** Le compteur : le prix, en gros, comme sur la planche de bord. */
export function Meter({ amount, caption }: { amount: number; caption?: string }) {
  return (
    <View accessible accessibilityLabel={`${caption ? `${caption} : ` : ''}${francs(amount)}`} style={styles.box}>
      {caption && (
        <Text as="small" tone="boardMuted">
          {caption}
        </Text>
      )}
      <View style={styles.line}>
        <Text as="meter" tone="taxi">
          {amount.toLocaleString('fr-FR')}
        </Text>
        <Text as="label" tone="boardMuted" style={styles.unit}>
          FCFA
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  unit: { paddingBottom: 4 },
});
