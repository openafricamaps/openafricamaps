import type { PlaceItem } from '@openafricamaps/sdk';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { palette } from './colors';
import { formatDistance } from './geo';

export interface OamPlacesListProps {
  places: readonly PlaceItem[];
  onPress?: (place: PlaceItem) => void;
  /** Shown only when the opening hours are known. Default "Open". */
  openLabel?: string;
  /** Default "Closed". */
  closedLabel?: string;
  /** Set it to false inside another scrolling view. */
  scrollEnabled?: boolean;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Called near the end of the list: load the next page. */
  onEndReached?: () => void;
}

/** A list of places: name, category, address, distance, open or closed. */
export function OamPlacesList({
  places,
  onPress,
  openLabel = 'Open',
  closedLabel = 'Closed',
  scrollEnabled = true,
  dark = false,
  style,
  onEndReached,
}: OamPlacesListProps) {
  const { ink, muted, line } = palette(dark);
  return (
    <FlatList
      data={places}
      keyExtractor={(place) => place.id}
      onEndReached={onEndReached}
      scrollEnabled={scrollEnabled}
      style={style}
      renderItem={({ item: place, index }) => {
        const details = [
          place.category?.name,
          place.address ?? place.geo.locality?.name,
          place.isOpenNow === null
            ? null
            : place.isOpenNow
              ? openLabel
              : closedLabel,
        ].filter(Boolean);
        return (
          <Pressable
            accessibilityRole={onPress ? 'button' : undefined}
            disabled={!onPress}
            onPress={() => onPress?.(place)}
            style={[
              styles.row,
              index > 0 && [styles.next, { borderColor: line }],
            ]}
          >
            <View style={styles.text}>
              <Text style={[styles.name, { color: ink }]}>{place.name}</Text>
              {details.length > 0 && (
                <Text style={[styles.detail, { color: muted }]}>
                  {details.join(' · ')}
                </Text>
              )}
            </View>
            {place.distanceMeters !== undefined && (
              <Text style={[styles.detail, { color: muted }]}>
                {formatDistance(place.distanceMeters)}
              </Text>
            )}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  next: { borderTopWidth: StyleSheet.hairlineWidth },
  text: { flex: 1 },
  name: { fontSize: 16 },
  detail: { fontSize: 13, marginTop: 2 },
});
