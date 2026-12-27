import type { Offer, Ride } from '@contract';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from '@/design/button';
import { Notice, SkeletonRows } from '@/design/feedback';
import { Sheet } from '@/design/sheet';
import { space } from '@/design/tokens';
import { messageOf } from '@/lib/api';
import { BAMAKO } from '@/lib/config';
import { useGuidance, useVoice } from '@/lib/guidance';
import { useLocation } from '@/lib/location';
import { useActiveRide, useDriverProfile, usePendingOffer, useRide } from '@/lib/queries';
import { RideMap } from '@/map/RideMap';
import type { MapView } from '@/map/types';
import { useShown } from '@/state/trip';
import { useSavedStyle } from '../shared/saved-style';
import { Stage } from '../shared/stage';
import { DutySheet, ReviewSheet } from './duty-sheet';
import { GuidanceBoard } from './guidance-board';
import { OfferSheet } from './offer-sheet';
import { CollectSheet, JobSheet } from './job-sheet';
import { useReporting, useSimulatedDrive } from './use-duty';

/** L'écran du chauffeur : la route, et ce qu'il doit faire maintenant. */
export function DriverHome() {
  const profile = useDriverProfile();
  const active = useActiveRide();
  const shown = useShown();
  const past = useRide(active.data ? null : shown.id);
  const online = profile.data?.online ?? false;
  const here = useLocation({ precise: online });
  const ride = active.data ?? null;
  const offer = usePendingOffer(online && !ride).data ?? null;
  const guidance = useGuidance(ride);
  /** L'étape pendant laquelle la personne a déplacé la carte : la suivante recadre. */
  const [freed, setFreed] = useState<string | null>(null);
  const voice = useVoice();

  useReporting(online || !!ride);
  useSimulatedDrive(guidance.route?.geometry ?? null);

  const runningId = active.data?.id;
  const { show } = shown;
  useEffect(() => {
    if (runningId) show(runningId);
  }, [runningId, show]);

  const finished = !ride && shown.id && past.data ? past.data : null;
  const guiding = ride?.status === 'assigned' || ride?.status === 'in_progress';
  const phase = ride ? `${ride.id}:${ride.status}` : offer ? offer.id : 'idle';
  const free = freed === phase;

  // Sans réseau, la carte enregistrée dans le téléphone prend le relais.
  const savedStyle = useSavedStyle();

  const me = here.fix ?? BAMAKO;
  const { state } = guidance;
  const at = (guiding && !state?.isOffRoute && state?.snappedPosition) || me;
  const view = free ? null : driverView({ ride, offer, finished, at, heading: here.fix?.heading ?? null, guiding });

  return (
    <Stage
      onRecenter={free ? () => setFreed(null) : null}
      map={
        <RideMap
          center={me}
          zoom={15}
          view={view}
          route={guiding ? guidance.route?.geometry : ride ? ride.route : finished ? finished.route : null}
          pickup={ride?.status === 'assigned' || ride?.status === 'arrived' ? ride.pickup : offer?.pickup}
          dropoff={(ride?.status !== 'assigned' && ride?.dropoff) || offer?.dropoff || finished?.dropoff}
          vehicle={
            here.fix && profile.data
              ? { point: at, heading: here.fix.heading, kind: profile.data.vehicle.kind }
              : null
          }
          onUserMove={() => setFreed(phase)}
          offlineStyle={savedStyle}
        />
      }
      top={
        guiding ? (
          <GuidanceBoard guidance={guidance} ride={ride!} />
        ) : (
          <View style={styles.top} pointerEvents="box-none">
            <IconButton icon="person" label="Mon compte" onPress={() => router.push('/compte')} />
            <View style={styles.right}>
              <IconButton icon="money" label="Mes revenus" onPress={() => router.push('/revenus')} />
              <IconButton
                icon={voice.on ? 'sound' : 'mute'}
                label={voice.on ? 'Couper la voix' : 'Remettre la voix'}
                onPress={voice.toggle}
              />
            </View>
          </View>
        )
      }
      sheet={(onHeight) => {
        if (ride) return <JobSheet key={`${ride.id}:${ride.status}`} ride={ride} guidance={guidance} onHeight={onHeight} />;
        if (finished) return <CollectSheet ride={finished} onHeight={onHeight} />;
        if (!profile.data) {
          return (
            <Sheet onHeight={onHeight} lamp={{ state: 'off', label: 'Taxi' }}>
              {profile.isError ? (
                <Notice tone="danger" action={{ label: 'Réessayer', onPress: () => void profile.refetch() }}>
                  {messageOf(profile.error)}
                </Notice>
              ) : (
                <SkeletonRows count={2} />
              )}
            </Sheet>
          );
        }
        if (profile.data.review !== 'approved') return <ReviewSheet profile={profile.data} onHeight={onHeight} />;
        if (offer) return <OfferSheet key={offer.id} offer={offer} onHeight={onHeight} />;
        return <DutySheet profile={profile.data} here={here} onHeight={onHeight} />;
      }}
    />
  );
}

function driverView({
  ride,
  offer,
  finished,
  at,
  heading,
  guiding,
}: {
  ride: Ride | null;
  offer: Offer | null;
  finished: Ride | null;
  at: { latitude: number; longitude: number };
  heading: number | null;
  guiding: boolean;
}): MapView {
  if (guiding) return { follow: at, heading: heading ?? 0, zoom: 16.5 };
  if (ride) return { fit: ride.route };
  if (offer) return { fit: [at, offer.pickup, offer.dropoff] };
  if (finished) return { fit: finished.route };
  return { follow: at, zoom: 14.5 };
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  right: { flexDirection: 'row', gap: space.sm },
});
