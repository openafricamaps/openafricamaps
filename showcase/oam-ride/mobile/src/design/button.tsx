import { useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './icon';
import { Text } from './text';
import { useTheme } from './theme';
import { motion, radius, space, touch, type Palette } from './tokens';

/** `taxi` : l'action de l'écran, une seule. `plain` : les autres. `danger` : ce qu'on ne défait pas. */
export type ButtonKind = 'taxi' | 'plain' | 'board' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  /** Précision lue par un lecteur d'écran. */
  hint?: string;
  style?: ViewStyle;
  testID?: string;
}

export function Button({
  label,
  onPress,
  kind = 'taxi',
  icon,
  busy = false,
  disabled = false,
  hint,
  style,
  testID,
}: ButtonProps) {
  const { colors, still } = useTheme();
  const [scale] = useState(() => new Animated.Value(1));
  const press = (to: number) =>
    Animated.timing(scale, {
      toValue: still ? 1 : to,
      duration: motion.quick,
      useNativeDriver: true,
    }).start();
  const { background, ink, border } = LOOK[kind];
  const off = disabled || busy;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: off, busy }}
        disabled={off}
        onPress={onPress}
        onPressIn={() => press(0.97)}
        onPressOut={() => press(1)}
        testID={testID}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor:
              kind === 'taxi' && pressed ? colors.taxiPressed : background ? colors[background] : undefined,
            borderColor: border ? colors[border] : 'transparent',
            minHeight: kind === 'taxi' ? touch.action : touch.min + 4,
          },
          // Éteint, il reste lisible : gris, et non transparent.
          disabled && !busy && { backgroundColor: colors.line, borderColor: colors.line },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors[ink]} />
        ) : (
          <>
            {icon && <Icon name={icon} size={22} color={colors[disabled ? 'muted' : ink]} />}
            <Text as="strong" tone={disabled ? 'muted' : ink} style={styles.label} center>
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const LOOK: Record<ButtonKind, { background?: keyof Palette; ink: keyof Palette; border?: keyof Palette }> = {
  taxi: { background: 'taxi', ink: 'onTaxi' },
  plain: { ink: 'text', border: 'outline' },
  board: { background: 'boardRaised', ink: 'onBoard', border: 'boardLine' },
  danger: { ink: 'danger', border: 'danger' },
};

/** Bouton rond sans texte, posé sur la carte ou dans un en-tête. */
export function IconButton({
  icon,
  label,
  onPress,
  onBoard = false,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  onBoard?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.round,
        {
          backgroundColor: onBoard ? colors.board : colors.surface,
          borderColor: onBoard ? colors.boardLine : colors.line,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Icon name={icon} color={onBoard ? colors.onBoard : colors.text} />
    </Pressable>
  );
}

/** Une ligne qui mène ailleurs, ou qui choisit. */
export function Row({
  icon,
  title,
  detail,
  onPress,
  trailing,
  selected,
  label,
  testID,
}: {
  icon?: IconName;
  title: string;
  detail?: string | null;
  onPress: () => void;
  trailing?: React.ReactNode;
  selected?: boolean;
  label?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? (detail ? `${title}, ${detail}` : title)}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.raised }]}
    >
      {icon && <Icon name={icon} size={22} color={colors.muted} />}
      <View style={styles.rowText}>
        <Text as="strong" numberOfLines={2}>
          {title}
        </Text>
        {detail ? (
          <Text as="small" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.control,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  label: { flexShrink: 1 },
  round: {
    width: touch.min,
    height: touch.min,
    borderRadius: touch.min / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.sm,
    marginHorizontal: -space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.control,
  },
  rowText: { flex: 1 },
});
