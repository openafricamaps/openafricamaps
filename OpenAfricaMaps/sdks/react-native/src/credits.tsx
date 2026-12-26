import type { OamClient } from '@openafricamaps/sdk';
import { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { palette } from './colors';
import { ICON } from './icon';

export interface OamCreditsProps {
  client: OamClient;
  dark?: boolean;
  /** Set it to true after a gesture on the map: only the icon stays. */
  compact?: boolean;
  /**
   * For a map without a network: a press first shows the licence here, since
   * the page of the server may not open.
   */
  offline?: boolean;
  style?: StyleProp<ViewStyle>;
}

const NAMES = '© OpenStreetMap · OpenAfricaMaps';
const TEXTS = {
  icon: '',
  short: '© OpenStreetMap',
  licence:
    '© OpenStreetMap contributors (ODbL 1.0)\nopenstreetmap.org/copyright\nOCHA COD-AB · OpenAfricaMaps',
};
/** The guideline of OpenStreetMap asks for five seconds, or a gesture. */
const SHOWN_MS = { short: 5_000, licence: 10_000 };

/**
 * The credits of the map: the OpenAfricaMaps icon and "© OpenStreetMap". The
 * text goes away after five seconds; the icon stays, and a press opens the
 * licences and every data source.
 *
 * `OamMap` shows it. Use it alone only where your own widgets would cover the
 * one of the map: the licence of the data requires it.
 * https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
 */
export function OamCredits({
  client,
  dark = false,
  compact = false,
  offline = false,
  style,
}: OamCreditsProps) {
  const [asked, setAsked] = useState<keyof typeof TEXTS>('short');
  const shown = compact && asked === 'short' ? 'icon' : asked;
  useEffect(() => {
    if (shown === 'icon') return;
    const timer = setTimeout(() => setAsked('icon'), SHOWN_MS[shown]);
    return () => clearTimeout(timer);
  }, [shown]);

  const { credits, ink } = palette(dark);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={shown === 'licence' ? TEXTS.licence : NAMES}
      hitSlop={8}
      onPress={() => {
        if (offline && shown !== 'licence') {
          setAsked('licence');
          return;
        }
        // Without a browser there is nothing to open.
        Linking.openURL(client.legalUrl()).catch(() => undefined);
      }}
      style={[styles.box, { backgroundColor: credits }, style]}
    >
      <Image source={dark ? ICON.dark : ICON.light} style={styles.icon} />
      {shown !== 'icon' && (
        <Text style={[styles.text, { color: ink }]}>{TEXTS[shown]}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 30,
    borderRadius: 15,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  icon: { width: 18, height: 18 },
  text: { flexShrink: 1, fontSize: 11, marginStart: 5, marginEnd: 4 },
});
