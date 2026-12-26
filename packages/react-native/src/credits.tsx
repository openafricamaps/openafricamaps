import type { OamClient } from '@openafricamaps/sdk';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { palette } from './colors';

export interface OamCreditsProps {
  client: OamClient;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Who made the map; a press opens the licences and every data source.
 *
 * `OamMap` shows it. Use it alone only where your own widgets would cover the
 * one of the map: the licence of the data requires it to stay visible.
 */
export function OamCredits({ client, dark = false, style }: OamCreditsProps) {
  const { credits, ink } = palette(dark);
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={8}
      onPress={() => {
        // Without a browser there is nothing to open.
        Linking.openURL(client.legalUrl()).catch(() => undefined);
      }}
      style={[styles.box, { backgroundColor: credits }, style]}
    >
      <Text style={[styles.text, { color: ink }]}>
        © OpenStreetMap · OpenAfricaMaps
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  text: { fontSize: 11 },
});
