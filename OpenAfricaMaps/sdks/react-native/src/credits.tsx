import type { OamClient } from '@openafricamaps/sdk';
import { useState } from 'react';
import {
  I18nManager,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { palette, type Palette } from './colors';
import { ICON } from './icon';

export interface OamCreditsProps {
  client: OamClient;
  dark?: boolean;
  /** Of the window: French, or else English. The one of the phone by default. */
  lang?: string;
  style?: StyleProp<ViewStyle>;
}

const NAMES = '© OpenStreetMap · OpenAfricaMaps';
const WORDS = {
  fr: {
    title: 'Données et licences',
    places: 'Rues et lieux',
    borders: 'Limites administratives',
    all: 'Toutes les licences',
    close: 'Fermer',
  },
  en: {
    title: 'Data and licences',
    places: 'Streets and places',
    borders: 'Administrative borders',
    all: 'All licences',
    close: 'Close',
  },
};

/**
 * The credits of the map: the OpenAfricaMaps icon and an "i". A press opens a
 * window with the sources of the data: OpenStreetMap first, whose licence asks
 * to be named. The window also works without a network.
 *
 * `OamMap` shows it. Use it alone only where your own widgets would cover the
 * one of the map: the licence of the data requires it.
 */
export function OamCredits({
  client,
  dark = false,
  lang = I18nManager.getConstants().localeIdentifier ?? '',
  style,
}: OamCreditsProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const words = WORDS[/^fr\b|^fr_/i.test(lang) ? 'fr' : 'en'];
  const colors = palette(dark);
  const { ink, muted, surface, line } = colors;
  const icon = dark ? ICON.dark : ICON.light;
  const rule = [styles.part, { borderTopColor: line }];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${NAMES} — ${words.title}`}
        hitSlop={9}
        onPress={() => setOpen(true)}
        style={[styles.box, { backgroundColor: colors.credits }, style]}
      >
        <Image source={icon} style={styles.icon} />
        <View style={[styles.info, { borderColor: ink }]}>
          <View style={[styles.dot, { backgroundColor: ink }]} />
          <View style={[styles.stem, { backgroundColor: ink }]} />
        </View>
      </Pressable>
      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={close}
      >
        <View style={styles.page}>
          <Pressable
            accessible={false}
            onPress={close}
            style={[StyleSheet.absoluteFill, styles.shade]}
            testID="oam-credits-outside"
          />
          <View
            accessibilityViewIsModal
            style={[styles.card, { backgroundColor: surface }]}
          >
            <ScrollView bounces={false} contentContainerStyle={styles.content}>
              <View style={styles.head}>
                <Image source={icon} style={styles.logo} />
                <Text
                  accessibilityRole="header"
                  style={[styles.title, { color: ink }]}
                >
                  OpenAfricaMaps
                </Text>
              </View>
              <View style={rule}>
                <Text style={[styles.label, { color: muted }]}>
                  {words.places}
                </Text>
                <Source
                  name="© OpenStreetMap contributors · ODbL 1.0"
                  url="https://www.openstreetmap.org/copyright"
                  colors={colors}
                />
              </View>
              <View style={rule}>
                <Text style={[styles.label, { color: muted }]}>
                  {words.borders}
                </Text>
                <Source
                  name="OCHA COD-AB · CC BY-IGO"
                  url="https://data.humdata.org/dashboards/cod"
                  colors={colors}
                />
              </View>
              <View style={[rule, styles.foot]}>
                <Source
                  name={words.all}
                  url={client.legalUrl()}
                  colors={colors}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={close}
                  style={[styles.close, { backgroundColor: ink }]}
                >
                  <Text style={[styles.closeText, { color: surface }]}>
                    {words.close}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Source(props: { name: string; url: string; colors: Palette }) {
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={6}
      // Without a browser there is nothing to open.
      onPress={() => void Linking.openURL(props.url).catch(() => undefined)}
      style={styles.source}
    >
      <Text style={[styles.sourceText, { color: props.colors.ink }]}>
        {props.name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 7,
  },
  icon: { width: 18, height: 18 },
  info: {
    width: 15,
    height: 15,
    borderWidth: 1.3,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.2,
  },
  dot: { width: 1.7, height: 1.7, borderRadius: 1 },
  stem: { width: 1.5, height: 4.6, borderRadius: 1 },
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  shade: { backgroundColor: 'rgba(22, 17, 15, 0.5)' },
  card: { width: '100%', maxWidth: 340, maxHeight: '100%', borderRadius: 16 },
  content: { padding: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 28, height: 28 },
  title: { flexShrink: 1, fontSize: 18, fontWeight: '600' },
  part: { marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  label: { fontSize: 13 },
  source: { paddingVertical: 4 },
  sourceText: {
    fontSize: 15,
    lineHeight: 21,
    textDecorationLine: 'underline',
  },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 16,
  },
  close: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 22,
    paddingHorizontal: 20,
  },
  closeText: { fontSize: 15, fontWeight: '600' },
});
