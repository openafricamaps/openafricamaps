import type { Ride, RideSummary } from '@contract';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Row } from '@/design/button';
import { Notice, Skeleton } from '@/design/feedback';
import { Icon } from '@/design/icon';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space, touch } from '@/design/tokens';
import { retryLocation, type useLocation } from '@/lib/location';
import { api } from '@/state/session';
import { describe, useHistory } from '@/lib/queries';
import { useTrip } from '@/state/trip';
import { End, whereabouts } from '../shared/ends';

/** « Où allez-vous ? » : une seule question, et les réponses les plus probables. */
export function WhereSheet({
  here,
  loading,
  onHeight,
}: {
  here: ReturnType<typeof useLocation>;
  loading: boolean;
  onHeight: (height: number) => void;
}) {
  const colors = useColors();
  const { pickup, place, set } = useTrip();
  const history = useHistory();
  const recent = lastPlaces(history.data?.pages[0]?.items ?? []);
  const start = useStart();

  const again = async (id: string) => {
    const ride = await api.get<Ride>(`/rides/${id}`);
    const { latitude, longitude, label } = ride.dropoff;
    set('dropoff', { latitude, longitude, name: label });
  };

  return (
    <Sheet onHeight={onHeight} lamp={{ state: 'on', label: 'Taxi' }}>
      <Text as="title">Où allez-vous ?</Text>
      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Chercher une destination"
        testID="chercher"
        disabled={loading}
        onPress={() => router.push('/recherche?pour=dropoff')}
        style={({ pressed }) => [
          styles.search,
          { backgroundColor: pressed ? colors.taxiPressed : colors.taxi },
        ]}
      >
        <Icon name="search" color={colors.onTaxi} />
        <Text as="strong" tone="onTaxi">
          Un quartier, un marché, un repère…
        </Text>
      </Pressable>

      {recent.map((ride) => (
        <Row
          key={ride.id}
          icon="clock"
          title={ride.to}
          detail={`Depuis ${ride.from}`}
          onPress={() => void again(ride.id).catch(() => undefined)}
        />
      ))}

      <Row
        icon="map"
        title="Montrer sur la carte"
        detail="Quand le lieu n’a pas de nom"
        onPress={() => place('dropoff')}
      />

      <View style={[styles.rule, { backgroundColor: colors.line }]} />
      {here.state === 'denied' && !pickup ? (
        <Notice icon="noLocation" action={{ label: 'Montrer mon départ', onPress: () => place('pickup') }}>
          Sans la localisation, dites-nous d’où vous partez.
        </Notice>
      ) : here.state === 'unavailable' && !pickup ? (
        <Notice icon="noLocation" action={{ label: 'Réessayer', onPress: () => void retryLocation() }}>
          Votre téléphone ne trouve pas sa position. Réessayez dehors, ou choisissez un départ.
        </Notice>
      ) : pickup ? (
        <End
          kind="Départ"
          label={start.label}
          detail={here.demo && !useTrip.getState().pickupChosen ? `Position de démonstration. ${start.detail}` : start.detail}
          onPress={() => router.push('/recherche?pour=pickup')}
        />
      ) : (
        <Skeleton width="70%" height={22} />
      )}
    </Sheet>
  );
}

/** Le départ, dit à l'africaine. Tant qu'il ne l'est pas, on dit au moins ce qu'il est. */
export function useStart(): { label: string; detail: string } {
  const { pickup, pickupChosen } = useTrip();
  // À une trentaine de mètres près : le téléphone bouge, l'adresse non.
  const near = pickup && {
    latitude: Number(pickup.latitude.toFixed(pickupChosen ? 6 : 4)),
    longitude: Number(pickup.longitude.toFixed(pickupChosen ? 6 : 4)),
    name: pickup.name,
  };
  const place = useQuery({
    queryKey: ['describe', near],
    queryFn: () => describe(near!),
    enabled: !!near,
    staleTime: Infinity,
    placeholderData: (before) => (pickupChosen ? undefined : before),
  });
  const fallback = pickupChosen ? (pickup?.name ?? 'Point choisi sur la carte') : 'Votre position';
  return place.data
    ? { label: place.data.label, detail: whereabouts(place.data) }
    : { label: fallback, detail: '' };
}

/** Les trois dernières destinations, sans doublon. */
function lastPlaces(rides: RideSummary[]): RideSummary[] {
  const seen = new Set<string>();
  return rides
    .filter(({ to, status }) => status === 'completed' && !seen.has(to) && seen.add(to))
    .slice(0, 2);
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.action,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
  },
  rule: { height: 1 },
});
