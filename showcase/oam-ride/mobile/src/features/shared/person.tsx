import type { DriverCard } from '@contract';
import { Linking, StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Tag } from '@/design/feedback';
import { Icon } from '@/design/icon';
import { Plate } from '@/design/plate';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { VehicleArt } from '@/design/vehicle';

export const callNumber = (number: string) => Linking.openURL(`tel:${number}`);

export function Rating({ value, count }: { value: number | null; count: number }) {
  const colors = useColors();
  if (value === null) {
    return (
      <Text as="small" tone="muted">
        Pas encore de note
      </Text>
    );
  }
  const text = value.toLocaleString('fr-FR', { minimumFractionDigits: 1 });
  return (
    <View accessible accessibilityLabel={`Note ${text} sur 5, ${count} avis`} style={styles.rating}>
      <Icon name="star" size={16} color={colors.text} bold />
      <Text as="label">{text}</Text>
      <Text as="small" tone="muted">
        ({count})
      </Text>
    </View>
  );
}

/** Qui vient, et dans quoi : la plaque d'abord, c'est elle qu'on cherche des yeux. */
export function DriverPanel({ driver, call = true }: { driver: DriverCard; call?: boolean }) {
  const { vehicle, phone } = driver;
  return (
    <View style={styles.panel}>
      <View style={styles.top}>
        <View style={styles.who}>
          <Text as="heading" numberOfLines={1}>
            {driver.name}
          </Text>
          <Text as="small" tone="muted" numberOfLines={2}>
            {`${vehicle.model}, ${vehicle.color.toLocaleLowerCase('fr')}`}
          </Text>
          <Rating value={driver.rating} count={driver.ratingCount} />
        </View>
        <View style={styles.art}>
          <VehicleArt kind={vehicle.kind} width={92} />
          <Plate number={vehicle.plate} />
        </View>
      </View>
      {driver.simulated && <Tag>Simulation : ce chauffeur est un programme</Tag>}
      {call && phone && !driver.simulated && (
        <Button kind="plain" icon="call" label="Appeler le chauffeur" onPress={() => void callNumber(phone)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.md },
  top: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  who: { flex: 1, gap: 2 },
  art: { alignItems: 'center', gap: space.xs },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
