import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, type DimensionValue } from 'react-native';
import { Icon, type IconName } from './icon';
import { Text } from './text';
import { useTheme } from './theme';
import { radius, space, touch } from './tokens';

/** Un message dans la page : ce qui ne va pas, et quoi faire. */
export function Notice({
  tone = 'info',
  icon = tone === 'danger' ? 'warning' : 'place',
  children,
  action,
}: {
  tone?: 'info' | 'danger';
  icon?: IconName;
  children: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  const ink = tone === 'danger' ? colors.danger : colors.text;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.notice,
        { backgroundColor: tone === 'danger' ? colors.dangerSurface : colors.raised },
      ]}
    >
      <Icon name={icon} size={22} color={ink} />
      <View style={styles.noticeText}>
        <Text as="small">{children}</Text>
        {action && (
          <Pressable
            accessibilityRole="button"
            onPress={action.onPress}
            style={styles.noticeAction}
            hitSlop={8}
          >
            <Text as="label" style={styles.underlined}>
              {action.label}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Une place gardée pour ce qui arrive. */
export function Skeleton({ width = '100%', height = 18 }: { width?: DimensionValue; height?: number }) {
  const { colors, still } = useTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [still, opacity]);
  return (
    <Animated.View
      style={{ width, height, opacity, borderRadius: 6, backgroundColor: colors.line }}
    />
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <View accessible accessibilityLabel="Chargement" style={styles.rows}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.rowGap}>
          <Skeleton width="62%" height={18} />
          <Skeleton width="40%" height={14} />
        </View>
      ))}
    </View>
  );
}

/** Rien à montrer, et pourquoi. */
export function Empty({ title, children }: { title: string; children: string }) {
  return (
    <View style={styles.empty}>
      <Text as="title" center>
        {title}
      </Text>
      <Text tone="muted" center>
        {children}
      </Text>
    </View>
  );
}

/** Posé sur ce qui vient du simulateur ou du seed : la règle est de le dire. */
export function Tag({ children, onBoard = false }: { children: string; onBoard?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tag, { borderColor: onBoard ? colors.boardMuted : colors.outline }]}>
      <Text as="small" tone={onBoard ? 'boardMuted' : 'muted'} style={styles.tagText}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    gap: space.md,
    borderRadius: radius.control,
    padding: space.md,
    alignItems: 'flex-start',
  },
  noticeText: { flex: 1, gap: 2 },
  noticeAction: { minHeight: touch.min - 12, justifyContent: 'center', alignSelf: 'flex-start' },
  underlined: { textDecorationLine: 'underline' },
  rows: { gap: space.xl, paddingVertical: space.lg },
  rowGap: { gap: space.sm },
  empty: { gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.lg },
  tag: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 4, paddingHorizontal: 6 },
  tagText: { fontSize: 13, lineHeight: 18 },
});
