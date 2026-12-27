import type { Quote, Ride } from '@contract';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from '@/design/button';
import { space } from '@/design/tokens';
import { BAMAKO } from '@/lib/config';
import { samePoint } from '@/lib/geo';
import { useLocation } from '@/lib/location';
import { askQuote, useActiveRide, useRide } from '@/lib/queries';
import { RideMap } from '@/map/RideMap';
import type { MapView, RideMapController } from '@/map/types';
import { useShown, useTrip } from '@/state/trip';
import { useSavedStyle } from '../shared/saved-style';
import { Stage } from '../shared/stage';
import { OrderSheet } from './order-sheet';
import { Crosshair, PlacingSheet } from './placing';
import { RideSheet } from './ride-sheet';
import { WhereSheet } from './where-sheet';

/** Au dixième de kilomètre : la carte se recadre par pas, pas à chaque seconde. */
const coarse = (value: number) => Math.round(value * 500) / 500;

/**
 * L'écran du client. La carte ne change jamais de place ; la feuille suit ce
 * qu'il fait : choisir, comparer, attendre, rouler, payer.
 */
export function ClientHome() {
  const here = useLocation();
  const trip = useTrip();
  const shown = useShown();
  const active = useActiveRide();
  const past = useRide(active.data ? null : shown.id);
  const ride = active.data ?? (shown.id ? (past.data ?? null) : null);
  const map = useRef<RideMapController>(null);
  /** L'étape pendant laquelle la personne a déplacé la carte : la suivante recadre. */
  const [freed, setFreed] = useState<string | null>(null);

  const runningId = active.data?.id;
  const { show } = shown;
  useEffect(() => {
    if (runningId) show(runningId);
  }, [runningId, show]);

  // Le départ suit le téléphone tant que le client n'en choisit pas un autre.
  const { follow } = trip;
  const unset = trip.pickup === null;
  useEffect(() => {
    if (here.fix) follow({ latitude: here.fix.latitude, longitude: here.fix.longitude });
    // Une course finie ou abandonnée vide le départ : il faut le remettre.
  }, [here.fix, follow, unset]);

  const { pickup, dropoff } = trip;
  const quote = useQuery({
    queryKey: ['quote', pickup, dropoff],
    queryFn: () => askQuote(pickup!, dropoff!),
    enabled: !!pickup && !!dropoff && !trip.placing && !ride,
    // Le serveur garde un prix dix minutes.
    staleTime: 8 * 60_000,
    refetchInterval: 8 * 60_000,
    placeholderData: (before: Quote | undefined) =>
      before && samePoint(before.pickup, pickup) && samePoint(before.dropoff, dropoff) ? before : undefined,
  });
  const option = quote.data?.options.find(({ kind }) => kind === trip.kind) ?? quote.data?.options[0];

  const phase = ride ? `ride:${ride.status}` : trip.placing ? `place:${trip.placing}` : dropoff ? 'order' : 'where';
  const free = freed === phase;

  // Sans réseau, la carte enregistrée dans le téléphone prend le relais.
  const savedStyle = useSavedStyle();

  const me = here.fix;
  const view = ((): MapView | null => {
    if (free) return null;
    if (ride) return rideView(ride);
    if (trip.placing) return { follow: trip[trip.placing] ?? me ?? BAMAKO, zoom: 16 };
    if (dropoff) return option ? { fit: option.route } : { fit: [pickup ?? me ?? BAMAKO, dropoff] };
    return { follow: pickup ?? me ?? BAMAKO, zoom: 15 };
  })();

  return (
    <Stage
      onRecenter={free ? () => setFreed(null) : null}
      map={
        <>
          <RideMap
            ref={map}
            center={me ?? BAMAKO}
            zoom={15}
            view={view}
            route={ride ? ride.route : dropoff && !trip.placing ? option?.route : null}
            pickup={ride ? ride.pickup : trip.placing === 'pickup' ? null : dropoff || trip.pickupChosen ? pickup : null}
            dropoff={ride ? ride.dropoff : trip.placing === 'dropoff' ? null : dropoff}
            vehicle={
              ride?.driver && ride.driverPosition
                ? { point: ride.driverPosition, heading: ride.driverPosition.heading, kind: ride.kind }
                : null
            }
            me={ride?.status === 'in_progress' ? null : me}
            onPress={trip.placing ? (point) => map.current?.moveTo(point) : undefined}
            onUserMove={() => setFreed(phase)}
            offlineStyle={savedStyle}
          />
          {trip.placing && <Crosshair end={trip.placing} />}
        </>
      }
      top={
        <View style={styles.top} pointerEvents="box-none">
          {trip.placing || (dropoff && !ride) ? (
            <IconButton
              icon="back"
              label={trip.placing ? 'Ne pas poser de point' : 'Changer de destination'}
              onPress={() => (trip.placing ? trip.place(null) : trip.clear())}
            />
          ) : (
            <>
              <IconButton icon="person" label="Mon compte" onPress={() => router.push('/compte')} />
              <IconButton icon="history" label="Mes courses" onPress={() => router.push('/courses')} />
            </>
          )}
        </View>
      }
      sheet={(onHeight) => {
        if (ride) return <RideSheet key={ride.id} ride={ride} onHeight={onHeight} />;
        if (trip.placing) {
          return <PlacingSheet end={trip.placing} center={() => map.current?.center() ?? null} onHeight={onHeight} />;
        }
        if (dropoff) return <OrderSheet quote={quote} option={option} onHeight={onHeight} />;
        return <WhereSheet here={here} onHeight={onHeight} loading={active.isPending} />;
      }}
    />
  );
}

function rideView(ride: Ride): MapView {
  const { status, driverPosition: at } = ride;
  const near = at && { latitude: coarse(at.latitude), longitude: coarse(at.longitude) };
  if (status === 'assigned' && near) return { fit: [near, ride.pickup] };
  if (status === 'arrived' || status === 'searching') return { follow: ride.pickup, zoom: 15.5 };
  if (status === 'in_progress' && near) return { fit: [near, ride.dropoff] };
  return { fit: ride.route };
}


const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
});
