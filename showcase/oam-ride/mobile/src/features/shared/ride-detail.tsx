import type { Ride } from '@contract';
import { StyleSheet, View } from 'react-native';
import { Notice, SkeletonRows, Tag } from '@/design/feedback';
import { Meter } from '@/design/meter';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { messageOf } from '@/lib/api';
import { dayAndTime, distance, KIND, STATUS, time } from '@/lib/format';
import { useRide } from '@/lib/queries';
import { RideMap } from '@/map/RideMap';
import { useUser } from '@/state/session';
import { RateRide } from '../client/rate-ride';
import { Ends, whereabouts } from './ends';
import { DriverPanel } from './person';
import { Screen } from './screen';

export function RideDetailScreen({ id }: { id: string }) {
  const { data: ride, isError, error, refetch } = useRide(id);
  return (
    <Screen title={ride ? `Course ${ride.code}` : 'Course'}>
      {isError ? (
        <Notice tone="danger" action={{ label: 'Réessayer', onPress: () => void refetch() }}>
          {messageOf(error)}
        </Notice>
      ) : ride ? (
        <Detail ride={ride} />
      ) : (
        <SkeletonRows />
      )}
    </Screen>
  );
}

function Detail({ ride }: { ride: Ride }) {
  const colors = useColors();
  const client = useUser()?.role === 'client';
  const done = ride.status === 'completed';
  return (
    <>
      <View style={[styles.map, { borderColor: colors.line }]}>
        <RideMap
          center={ride.pickup}
          view={{ fit: ride.route }}
          route={ride.route}
          pickup={ride.pickup}
          dropoff={ride.dropoff}
        />
      </View>
      <View style={[styles.board, { backgroundColor: colors.board }]}>
        <Meter amount={ride.price ?? ride.estimate} caption={done ? 'Payé en espèces' : 'Prix annoncé'} />
        <View>
          <Text as="label" tone="onBoard" style={styles.right}>
            {STATUS[ride.status]}
          </Text>
          <Text as="small" tone="boardMuted" style={styles.right}>
            {dayAndTime(ride.requestedAt)}
          </Text>
        </View>
      </View>
      <Ends
        from={{ label: ride.pickup.label, detail: whereabouts(ride.pickup) }}
        to={{ label: ride.dropoff.label, detail: whereabouts(ride.dropoff) }}
      />
      <View>
        <Fact name="Véhicule" value={KIND[ride.kind]} />
        <Fact
          name="Distance"
          value={
            ride.drivenMeters === null
              ? `${distance(ride.distanceMeters)} prévus`
              : `${distance(ride.drivenMeters)} mesurés sur la route`
          }
        />
        {ride.startedAt && ride.endedAt && done && (
          <Fact name="À bord" value={`De ${time(ride.startedAt)} à ${time(ride.endedAt)}`} />
        )}
        {ride.note && <Fact name="Note au chauffeur" value={ride.note} />}
        {ride.cancelReason && <Fact name="Raison" value={ride.cancelReason} />}
      </View>
      {client && ride.driver && <DriverPanel driver={ride.driver} call={false} />}
      {client && ride.driver && done && <RateRide ride={ride} />}
      {!client && ride.client && <Fact name="Client" value={ride.client.name} />}
      {!client && ride.rating && (
        <Fact
          name="Note reçue"
          value={`${ride.rating.stars} sur 5${ride.rating.comment ? ` : « ${ride.rating.comment} »` : ''}`}
        />
      )}
      {ride.demo && <Tag>Donnée de démonstration</Tag>}
    </>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  const colors = useColors();
  return (
    <View accessible style={[styles.fact, { borderColor: colors.line }]}>
      <Text as="small" tone="muted" style={styles.name}>
        {name}
      </Text>
      <Text as="strong" style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 240, borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  board: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.md,
    borderRadius: radius.card,
    padding: space.lg,
  },
  right: { textAlign: 'right' },
  fact: { flexDirection: 'row', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1 },
  name: { width: 104, paddingTop: 2 },
  value: { flex: 1 },
});
