import type { Place } from '@contract';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '@/design/icon';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space, touch } from '@/design/tokens';

/** « Près de la pharmacie X · 6CQX2J5M+4P » : comment on explique un lieu ici. */
export const whereabouts = ({ landmark, plusCode }: Partial<Pick<Place, 'landmark' | 'plusCode'>>) =>
  [landmark, plusCode].filter(Boolean).join(' · ');

interface Shown {
  label: string;
  detail?: string;
}

/** Départ et arrivée, reliés comme sur la carte. Touchables, ils se changent. */
export function Ends({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: Shown;
  to: Shown;
  onFrom?: () => void;
  onTo?: () => void;
}) {
  const colors = useColors();
  return (
    <View>
      <End kind="Départ" {...from} onPress={onFrom} />
      <View style={[styles.link, { borderColor: colors.outline }]} />
      <End kind="Arrivée" {...to} onPress={onTo} />
    </View>
  );
}

export function End({ kind, label, detail, onPress }: Shown & { kind: 'Départ' | 'Arrivée'; onPress?: () => void }) {
  const colors = useColors();
  const start = kind === 'Départ';
  const body = (
    <>
      <View
        style={[
          styles.mark,
          start
            ? { backgroundColor: colors.taxi, borderColor: colors.text, borderRadius: 8 }
            : { backgroundColor: colors.text, borderColor: colors.text, borderRadius: 2 },
        ]}
      />
      <View style={styles.text}>
        <Text as="strong" numberOfLines={2}>
          {label}
        </Text>
        {detail ? (
          <Text as="small" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {onPress && <Icon name="edit" size={20} color={colors.muted} />}
    </>
  );
  const name = `${kind} : ${label}${detail ? `, ${detail}` : ''}`;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint="Changer"
      onPress={onPress}
      style={({ pressed }) => [styles.end, pressed && { backgroundColor: colors.raised }]}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={name} style={styles.end}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.min,
    paddingVertical: 6,
    borderRadius: radius.control,
  },
  mark: { width: 16, height: 16, borderWidth: 2.5 },
  text: { flex: 1 },
  link: { position: 'absolute', left: 7, top: '50%', height: 22, marginTop: -11, borderLeftWidth: 2, borderStyle: 'dotted' },
});
