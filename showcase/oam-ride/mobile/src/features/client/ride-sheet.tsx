import type { Ride } from '@contract';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Checker } from '@/design/checker';
import { Notice, Tag } from '@/design/feedback';
import { Meter } from '@/design/meter';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { space } from '@/design/tokens';
import { useAwake } from '@/lib/awake';
import { messageOf } from '@/lib/api';
import { distance, duration, francs, KIND } from '@/lib/format';
import { linePoints, metersBetween } from '@/lib/geo';
import { keepRide } from '@/lib/queries';
import { api } from '@/state/session';
import { useShown, useTrip } from '@/state/trip';
import { Ask } from '../shared/confirm';
import { Ends, whereabouts } from '../shared/ends';
import { DriverPanel } from '../shared/person';
import { RateRide } from './rate-ride';

type OnHeight = { onHeight: (height: number) => void };

/** La course, du premier appel au reçu. */
export function RideSheet({ ride, onHeight }: { ride: Ride } & OnHeight) {
  switch (ride.status) {
    case 'searching':
      return <Searching ride={ride} onHeight={onHeight} />;
    case 'unserved':
      return <Unserved ride={ride} onHeight={onHeight} />;
    case 'cancelled':
      return <Cancelled ride={ride} onHeight={onHeight} />;
    case 'completed':
      return <Receipt ride={ride} onHeight={onHeight} />;
    default:
      return <OnTheWay ride={ride} onHeight={onHeight} />;
  }
}

/** Temps restant, demandé au serveur : lui seul voit la route et le chauffeur. */
function useEta(ride: Ride): number | null {
  const eta = useQuery({
    queryKey: ['eta', ride.id, ride.status],
    queryFn: () => api.get<{ seconds: number | null }>(`/rides/${ride.id}/eta`),
    enabled: ride.status === 'assigned' || ride.status === 'in_progress',
    refetchInterval: 15_000,
  });
  return eta.data?.seconds ?? (ride.status === 'assigned' ? ride.pickupSeconds : ride.durationSeconds);
}

function Searching({ ride, onHeight }: { ride: Ride } & OnHeight) {
  return (
    <Sheet
      onHeight={onHeight}
      lamp={{ state: 'calling', label: 'On appelle' }}
      board={
        <View style={styles.board}>
          <Meter amount={ride.estimate} caption="Prix estimé" />
          <Cancel ride={ride} />
        </View>
      }
    >
      <Text as="title">On cherche votre {KIND[ride.kind].toLocaleLowerCase('fr')}</Text>
      <Text tone="muted" accessibilityLiveRegion="polite">
        {ride.asked === 0
          ? 'On regarde qui est le plus près de vous par la route.'
          : ride.asked === 1
            ? 'Un chauffeur proche est appelé. Il a vingt secondes pour répondre.'
            : `${ride.asked} chauffeurs proches ont été appelés.`}
      </Text>
      <Ends
        from={{ label: ride.pickup.label, detail: whereabouts(ride.pickup) }}
        to={{ label: ride.dropoff.label, detail: whereabouts(ride.dropoff) }}
      />
    </Sheet>
  );
}

function Unserved({ ride, onHeight }: { ride: Ride } & OnHeight) {
  const again = useAgain(ride);
  return (
    <Sheet
      onHeight={onHeight}
      lamp={{ state: 'off', label: 'Personne' }}
      board={
        <View style={styles.board}>
          <Button kind="board" label="Fermer" onPress={useShown.getState().hide} style={styles.half} />
          <Button icon="retry" label="Redemander" onPress={again} style={styles.half} />
        </View>
      }
    >
      <Text as="title">Aucun taxi libre près de vous</Text>
      <Text tone="muted">
        {ride.asked === 0
          ? `Aucune ${ride.kind === 'moto' ? 'moto' : 'voiture'} n’est en ligne autour de ce départ. Essayez ${ride.kind === 'moto' ? 'en taxi' : 'en moto'}, ou dans quelques minutes.`
          : 'Les chauffeurs appelés étaient pris. Il s’en libère toutes les quelques minutes. Vous n’avez rien à payer.'}
      </Text>
    </Sheet>
  );
}

function Cancelled({ ride, onHeight }: { ride: Ride } & OnHeight) {
  const again = useAgain(ride);
  const by = ride.cancelledBy;
  return (
    <Sheet
      onHeight={onHeight}
      lamp={{ state: 'off', label: 'Annulée' }}
      board={
        <View style={styles.board}>
          <Button kind="board" label="Fermer" onPress={useShown.getState().hide} style={styles.half} />
          {by !== 'client' && <Button label="Redemander" onPress={again} style={styles.half} />}
        </View>
      }
    >
      <Text as="title">{by === 'client' ? 'Course annulée' : 'Votre course a été annulée'}</Text>
      <Text tone="muted">
        {by === 'driver'
          ? 'Le chauffeur vous attendait et ne vous a pas trouvé. Vous n’avez rien à payer.'
          : by === 'admin'
            ? `Le central a arrêté cette course${ride.cancelReason ? ` : ${ride.cancelReason}` : ''}. Vous n’avez rien à payer.`
            : 'Vous n’avez rien à payer.'}
      </Text>
    </Sheet>
  );
}

function OnTheWay({ ride, onHeight }: { ride: Ride } & OnHeight) {
  useAwake();
  const seconds = useEta(ride);
  const { status, driver } = ride;
  const lamp =
    status === 'arrived'
      ? ({ state: 'calling', label: 'Il est là' } as const)
      : status === 'assigned'
        ? ({ state: 'on', label: seconds === null ? 'En route' : `Dans ${duration(seconds)}` } as const)
        : ({ state: 'off', label: 'En course' } as const);

  return (
    <Sheet
      onHeight={onHeight}
      lamp={lamp}
      board={
        <View style={styles.board}>
          <Meter amount={ride.estimate} caption={`Estimé, ${francs(ride.ceiling)} au plus`} />
          {status === 'in_progress' ? (
            <View style={styles.arrival}>
              <Text as="small" tone="boardMuted">
                Arrivée dans
              </Text>
              <Text as="digits" tone="onBoard">
                {seconds === null ? '—' : duration(seconds)}
              </Text>
            </View>
          ) : (
            <Cancel ride={ride} />
          )}
        </View>
      }
    >
      <Text as="title" accessibilityLiveRegion="polite">
        {status === 'assigned'
          ? `${firstName(driver?.name)} vient vous chercher`
          : status === 'arrived'
            ? `${firstName(driver?.name)} vous attend`
            : `En route vers ${ride.dropoff.label}`}
      </Text>
      {status === 'in_progress' && (
        <Checker progress={progressOf(ride)} label="Avancement de la course" />
      )}
      {driver && <DriverPanel driver={driver} />}
      <Ends
        from={{ label: ride.pickup.label, detail: whereabouts(ride.pickup) }}
        to={{ label: ride.dropoff.label, detail: whereabouts(ride.dropoff) }}
      />
      <Text as="small" tone="muted">
        {`Course ${ride.code}. Donnez ce code au chauffeur s’il vous le demande.`}
      </Text>
    </Sheet>
  );
}

function Receipt({ ride, onHeight }: { ride: Ride } & OnHeight) {
  const { hide } = useShown();
  const price = ride.price ?? ride.estimate;
  const gap = price - ride.estimate;
  return (
    <Sheet
      onHeight={onHeight}
      lamp={{ state: 'on', label: 'Arrivé' }}
      board={
        <View style={styles.board}>
          <Meter amount={price} caption="À payer en espèces" />
          <Button kind={ride.rating ? 'taxi' : 'board'} label="Terminer" onPress={hide} testID="terminer" />
        </View>
      }
    >
      <Text as="title">Vous êtes arrivé</Text>
      <Text tone="muted">
        {ride.drivenMeters === null
          ? 'La distance n’a pas pu être mesurée : vous payez le prix annoncé.'
          : gap === 0
            ? `${distance(ride.drivenMeters)} parcourus. C’est le prix annoncé.`
            : `${distance(ride.drivenMeters)} parcourus, au lieu de ${distance(ride.distanceMeters)} prévus : ${francs(Math.abs(gap))} de ${gap > 0 ? 'plus' : 'moins'}.`}
      </Text>
      {ride.driver && <RateRide ride={ride} />}
      {ride.driver?.simulated && <Tag>Simulation : aucune somme n’est due</Tag>}
    </Sheet>
  );
}

function Cancel({ ride }: { ride: Ride }) {
  const [asking, setAsking] = useState(false);
  const { hide } = useShown();
  const cancel = useMutation({
    mutationFn: (reason: string) => api.post<Ride>(`/rides/${ride.id}/cancel`, { reason }),
    onSuccess: (next) => {
      setAsking(false);
      keepRide(next);
      hide();
    },
  });
  const reasons =
    ride.status === 'searching'
      ? ['Je n’en ai plus besoin', 'C’est trop long', 'Je me suis trompé de trajet']
      : ['Je n’en ai plus besoin', 'Le chauffeur est trop loin', 'Le chauffeur me le demande', 'Autre raison'];
  return (
    <>
      <Button kind="board" label="Annuler" onPress={() => setAsking(true)} testID="annuler" />
      <Ask open={asking} title="Annuler la course ?" onClose={() => setAsking(false)}>
        <Text tone="muted">C’est gratuit. Dites-nous juste pourquoi.</Text>
        {cancel.isError && <Notice tone="danger">{messageOf(cancel.error)}</Notice>}
        {reasons.map((reason) => (
          <Button
            key={reason}
            kind="plain"
            label={reason}
            busy={cancel.isPending && cancel.variables === reason}
            disabled={cancel.isPending}
            onPress={() => cancel.mutate(reason)}
          />
        ))}
        <Button label="Garder ma course" onPress={() => setAsking(false)} />
      </Ask>
    </>
  );
}

/** Le même trajet, à nouveau : il repasse par le prix, qui a pu changer. */
function useAgain(ride: Ride) {
  return () => {
    const trip = useTrip.getState();
    trip.set('pickup', { ...ride.pickup, name: ride.pickup.label });
    trip.set('dropoff', { ...ride.dropoff, name: ride.dropoff.label });
    trip.choose(ride.kind);
    trip.write(ride.note ?? '');
    useShown.getState().hide();
  };
}

const firstName = (name: string | undefined) => name?.split(' ')[0] ?? 'Le chauffeur';

/** Part du trajet déjà faite, d'après le point du trajet le plus proche du véhicule. */
export function progressOf({ route, driverPosition }: Pick<Ride, 'route' | 'driverPosition'>): number {
  if (!driverPosition) return 0;
  const points = linePoints(route);
  let total = 0;
  let done = 0;
  let nearest = Infinity;
  points.forEach((point, index) => {
    const before = points[index - 1];
    if (before) total += metersBetween(before, point);
    const away = metersBetween(driverPosition, point);
    if (away < nearest) {
      nearest = away;
      done = total;
    }
  });
  return total === 0 ? 0 : done / total;
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' },
  half: { flexGrow: 1, flexBasis: 130 },
  arrival: { alignItems: 'flex-end' },
});
