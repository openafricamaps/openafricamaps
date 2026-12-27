import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lamp, type LampState } from './lamp';
import { useTheme } from './theme';
import { motion, radius, space, touch } from './tokens';

/**
 * La feuille basse. Le lumignon est posé sur son bord ; la planche de bord, en
 * encre, reste en bas avec le prix et l'action, sous le pouce.
 *
 * On la baisse en la tirant, ou en touchant sa poignée, pour voir la carte. La
 * planche ne se cache jamais.
 */
export function Sheet({
  lamp,
  children,
  board,
  onHeight,
  collapsible = true,
}: {
  lamp?: { state: LampState; label: string };
  children: ReactNode;
  board?: ReactNode;
  /** Hauteur occupée en bas de l'écran, pour cadrer la carte au-dessus. */
  onHeight?: (height: number) => void;
  collapsible?: boolean;
}) {
  const { colors, still } = useTheme();
  const { height: screen } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(true);
  const [body, setBody] = useState(0);
  const [boardHeight, setBoardHeight] = useState(0);
  const max = Math.round(screen * (board ? 0.46 : 0.6));
  const shown = open ? Math.min(body, max) : 0;
  const [height] = useState(() => new Animated.Value(0));
  const first = useRef(true);

  useEffect(() => {
    if (body === 0) return undefined;
    const move = Animated.timing(height, {
      toValue: shown,
      duration: still || first.current ? 0 : motion.normal,
      // Une hauteur ne s'anime pas sur le fil natif ; la feuille est courte.
      useNativeDriver: false,
    });
    first.current = false;
    move.start();
    return () => move.stop();
  }, [shown, body, still, height]);

  const total = shown + boardHeight + HANDLE + (board ? 0 : insets.bottom);
  useEffect(() => onHeight?.(total), [total, onHeight]);

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dy, dx }) => Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx),
      onPanResponderRelease: (_, { dy }) => setOpen(dy < 0),
    }),
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.place}
      pointerEvents="box-none"
    >
      {lamp && (
        <View style={styles.lamp} pointerEvents="none">
          <Lamp {...lamp} />
        </View>
      )}
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            borderColor: colors.board,
            paddingBottom: board ? 0 : insets.bottom,
          },
        ]}
      >
        {collapsible ? (
          <Pressable
            {...pan.panHandlers}
            accessibilityRole="button"
            accessibilityLabel={open ? 'Baisser la feuille pour voir la carte' : 'Remonter la feuille'}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((before) => !before)}
            hitSlop={{ top: 12, bottom: 12 }}
            style={styles.handle}
          >
            <View style={[styles.grip, { backgroundColor: colors.outline }]} />
          </Pressable>
        ) : (
          <View style={styles.handle} />
        )}
        <Animated.View style={{ height }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            scrollEnabled={body > max}
            // Baissée, elle n'est plus lue ni atteinte au clavier.
            aria-hidden={!open}
            style={!open && { display: 'none' }}
          >
            <View
              onLayout={(event) => setBody(Math.ceil(event.nativeEvent.layout.height))}
              style={styles.content}
            >
              {children}
            </View>
          </ScrollView>
        </Animated.View>
        {board && (
          <View
            onLayout={(event) => setBoardHeight(event.nativeEvent.layout.height)}
            style={[
              styles.board,
              { backgroundColor: colors.board, paddingBottom: space.md + insets.bottom },
            ]}
          >
            {board}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const HANDLE = 28;

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  lamp: { marginLeft: space.xl, marginBottom: -1 },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 3,
    overflow: 'hidden',
  },
  handle: { height: HANDLE, alignItems: 'center', justifyContent: 'center' },
  grip: { width: 40, height: 4, borderRadius: 2 },
  content: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.md },
  board: { paddingHorizontal: space.lg, paddingTop: space.md, minHeight: touch.action },
});
