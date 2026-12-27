import type { DriverProfile } from '@contract';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button, Row } from '@/design/button';
import { Notice, Tag } from '@/design/feedback';
import { Meter } from '@/design/meter';
import { Plate } from '@/design/plate';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { space } from '@/design/tokens';
import { VehicleArt } from '@/design/vehicle';
import { messageOf } from '@/lib/api';
import { config } from '@/lib/config';
import { plural } from '@/lib/format';
import { retryLocation, type useLocation } from '@/lib/location';
import { keys, queries, useEarnings } from '@/lib/queries';
import { api, useUser } from '@/state/session';
import { Rating } from '../shared/person';
import { useSimulation } from './use-duty';

type OnHeight = { onHeight: (height: number) => void };

/** Le lumignon : allumé, on est appelé ; éteint, on ne l'est pas. */
export function DutySheet({
  profile,
  here,
  onHeight,
}: { profile: DriverProfile; here: ReturnType<typeof useLocation> } & OnHeight) {
  const user = useUser();
  const earnings = useEarnings();
  const simulation = useSimulation();
  const { online, vehicle } = profile;
  const turn = useMutation({
    mutationFn: (on: boolean) =>
      api.put<DriverProfile>('/driver/online', {
        online: on,
        position: here.fix && { latitude: here.fix.latitude, longitude: here.fix.longitude },
      }),
    onSuccess: (next) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      queries.setQueryData(keys.driver, next);
      void queries.invalidateQueries({ queryKey: keys.offer });
    },
  });
  const today = earnings.data?.today;

  return (
    <Sheet
      onHeight={onHeight}
      lamp={{ state: online ? 'on' : 'off', label: online ? 'Libre' : 'Éteint' }}
      board={
        <View style={styles.board}>
          <Meter
            amount={today?.amount ?? 0}
            caption={today ? `Aujourd’hui, ${plural(today.rides, 'course')}` : 'Aujourd’hui'}
          />
          <Button
            kind={online ? 'board' : 'taxi'}
            label={online ? 'Éteindre' : 'Allumer'}
            hint={online ? 'Vous ne serez plus appelé' : 'Vous recevrez les demandes proches'}
            busy={turn.isPending}
            disabled={!online && !here.fix}
            onPress={() => turn.mutate(!online)}
            testID="allumer"
            style={styles.turn}
          />
        </View>
      }
    >
      <Text as="title" accessibilityLiveRegion="polite">
        {online ? 'Vous êtes libre' : `Bonjour ${user?.name.split(' ')[0] ?? ''}`}
      </Text>
      <Text tone="muted">
        {online
          ? 'Gardez l’application ouverte. Les demandes proches arrivent ici, avec une sonnerie et une voix.'
          : 'Allumez votre lumignon pour être appelé.'}
      </Text>
      {turn.isError && <Notice tone="danger">{messageOf(turn.error)}</Notice>}
      {!here.fix && here.state !== 'asking' && (
        <Notice
          tone="danger"
          icon="noLocation"
          action={{ label: 'Réessayer', onPress: () => void retryLocation() }}
        >
          {here.state === 'denied'
            ? 'La localisation est refusée. Sans elle, on ne peut pas vous appeler : autorisez-la dans les réglages du téléphone.'
            : 'Votre téléphone ne trouve pas sa position. Sortez du garage, puis réessayez.'}
        </Notice>
      )}
      <View style={styles.vehicle}>
        <VehicleArt kind={vehicle.kind} width={92} />
        <View style={styles.vehicleText}>
          <Text as="strong" numberOfLines={2}>{`${vehicle.model}, ${vehicle.color.toLocaleLowerCase('fr')}`}</Text>
          <Rating value={profile.rating} count={profile.ratingCount} />
        </View>
        <Plate number={vehicle.plate} />
      </View>
      {config.simulate > 0 && (
        <Row
          icon="map"
          title="Conduite simulée"
          detail={
            simulation.on
              ? 'Le véhicule suit le trajet tout seul, sans GPS'
              : 'Éteinte : la vraie position du téléphone est utilisée'
          }
          selected={simulation.on}
          onPress={simulation.toggle}
          trailing={<Tag>{simulation.on ? 'Simulation' : 'Réel'}</Tag>}
        />
      )}
    </Sheet>
  );
}

const REVIEW = {
  pending: {
    lamp: 'À l’étude',
    title: 'Votre dossier est à l’étude',
    text: 'Le central vérifie votre permis et votre véhicule. Cette page change toute seule dès qu’il a répondu.',
  },
  rejected: {
    lamp: 'Refusé',
    title: 'Votre dossier est refusé',
    text: 'Corrigez ce qui ne va pas, et il repartira à l’étude.',
  },
  suspended: {
    lamp: 'Suspendu',
    title: 'Votre compte est suspendu',
    text: 'Vous ne recevez plus de demandes. Adressez-vous au central.',
  },
} as const;

export function ReviewSheet({ profile, onHeight }: { profile: DriverProfile } & OnHeight) {
  if (profile.review === 'approved') return null;
  const { lamp, title, text } = REVIEW[profile.review];
  return (
    <Sheet onHeight={onHeight} lamp={{ state: profile.review === 'pending' ? 'calling' : 'off', label: lamp }}>
      <Text as="title">{title}</Text>
      <Text tone="muted">{text}</Text>
      {profile.reviewNote && <Notice tone="danger">{`Le central écrit : « ${profile.reviewNote} »`}</Notice>}
      <View style={styles.vehicle}>
        <VehicleArt kind={profile.vehicle.kind} width={92} />
        <View style={styles.vehicleText}>
          <Text as="strong">{`${profile.vehicle.model}, ${profile.vehicle.color.toLocaleLowerCase('fr')}`}</Text>
          <Text as="small" tone="muted">{`Permis ${profile.licence}`}</Text>
        </View>
        <Plate number={profile.vehicle.plate} />
      </View>
      {profile.review !== 'suspended' && (
        <Button
          kind={profile.review === 'rejected' ? 'taxi' : 'plain'}
          icon="edit"
          label="Corriger mon véhicule"
          onPress={() => router.push('/vehicule')}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, flexWrap: 'wrap' },
  turn: { flexGrow: 1, maxWidth: 200, minWidth: 130 },
  vehicle: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  vehicleText: { flex: 1, gap: 2 },
});
