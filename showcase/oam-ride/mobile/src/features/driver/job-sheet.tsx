import type { Ride } from '@contract';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Checker } from '@/design/checker';
import { Notice, Tag } from '@/design/feedback';
import { Icon } from '@/design/icon';
import { Meter } from '@/design/meter';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { useAwake } from '@/lib/awake';
import { messageOf } from '@/lib/api';
import { distance, duration, francs } from '@/lib/format';
import type { Guidance } from '@/lib/guidance';
import { keepRide, keys, queries } from '@/lib/queries';
import { flushTrack } from '@/lib/track';
import { api } from '@/state/session';
import { useShown } from '@/state/trip';
import { Ask } from '../shared/confirm';
import { Ends, whereabouts } from '../shared/ends';
import { callNumber } from '../shared/person';
import { useSimulation } from './use-duty';

type OnHeight = { onHeight: (height: number) => void };

const STEP = {
  assigned: { path: 'arrive', label: 'Je suis arrivé' },
  arrived: { path: 'start', label: 'Le client est à bord' },
  in_progress: { path: 'complete', label: 'Terminer la course' },
} as const;
type Step = keyof typeof STEP;

/** Ce que le chauffeur fait maintenant, et le seul bouton qui le fait avancer. */
export function JobSheet({ ride, guidance, onHeight }: { ride: Ride; guidance: Guidance } & OnHeight) {
  useAwake();
  const status = ride.status as Step;
  const step = STEP[status];
  const simulated = useSimulation((simulation) => simulation.on);
  const next = useMutation({
    mutationFn: async () => {
      // Le prix dépend du trajet : tout ce qui est gardé ici part d'abord.
      if (status === 'in_progress') await flushTrack();
      return api.post<Ride>(`/driver/rides/${ride.id}/${step.path}`);
    },
    onSuccess: (after) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      keepRide(after);
      void queries.invalidateQueries({ queryKey: keys.driver });
    },
  });
  const { state } = guidance;
  const guided = state && state.status !== 'starting' && state.status !== 'idle';
  const seconds = guided ? state.remainingDurationSeconds : null;
  const meters = guided ? state.remainingDistanceMeters : null;
  const near = state?.status === 'arrived';

  return (
    <Sheet
      onHeight={onHeight}
      lamp={
        status === 'arrived'
          ? { state: 'calling', label: 'Il descend' }
          : { state: 'off', label: status === 'assigned' ? 'Réservé' : 'Occupé' }
      }
      board={
        <View style={styles.board}>
          {status !== 'arrived' && (
            <View style={styles.numbers}>
              <Number label="Reste" value={meters === null ? '—' : distance(meters)} />
              <Number label="Temps" value={seconds === null ? '—' : duration(seconds)} />
              <Number label="Prix" value={francs(ride.estimate)} strong />
            </View>
          )}
          <Button
            label={step.label}
            // Encore loin, le bouton reste utile mais ne crie pas : le jaune attend l'arrivée.
            kind={status === 'arrived' || near ? 'taxi' : 'board'}
            busy={next.isPending}
            onPress={() => next.mutate()}
            testID="etape"
          />
        </View>
      }
    >
      <View style={styles.head}>
        <View style={styles.who}>
          <Text as="title" numberOfLines={2}>
            {status === 'in_progress' ? ride.dropoff.label : (ride.client?.name ?? 'Votre client')}
          </Text>
          <Text as="small" tone="muted" numberOfLines={3}>
            {status === 'in_progress'
              ? whereabouts(ride.dropoff)
              : [ride.pickup.label, whereabouts(ride.pickup)].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      {next.isError && <Notice tone="danger">{messageOf(next.error)}</Notice>}
      {status === 'arrived' && <Waiting ride={ride} />}
      {ride.note && status !== 'in_progress' && <Note>{ride.note}</Note>}
      {status !== 'in_progress' && (
        <View style={styles.actions}>
          {ride.client?.phone && (
            <Button
              kind="plain"
              icon="call"
              label="Appeler"
              onPress={() => void callNumber(ride.client!.phone!)}
              style={styles.grow}
            />
          )}
          {status === 'assigned' && <Release ride={ride} />}
        </View>
      )}
      {status === 'in_progress' && (
        <Ends
          from={{ label: ride.pickup.label }}
          to={{ label: ride.dropoff.label, detail: `Course ${ride.code}` }}
        />
      )}
      {simulated && <Tag>Conduite simulée</Tag>}
    </Sheet>
  );
}

function Number({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label} : ${value}`}>
      <Text as="small" tone="boardMuted">
        {label}
      </Text>
      <Text as="digits" tone={strong ? 'taxi' : 'onBoard'}>
        {value}
      </Text>
    </View>
  );
}

function Note({ children }: { children: string }) {
  const colors = useColors();
  return (
    <View style={styles.note} accessible accessibilityLabel={`Note du client : ${children}`}>
      <Icon name="note" size={20} color={colors.muted} />
      <Text style={styles.noteText}>{`« ${children} »`}</Text>
    </View>
  );
}

/** Trois minutes d'attente, puis le chauffeur peut repartir. */
const NO_SHOW_MS = 180_000;

function Waiting({ ride }: { ride: Ride }) {
  const [since] = useState(() => {
    const waited = ride.arrivedAt ? Date.now() - Date.parse(ride.arrivedAt) : 0;
    // Une horloge en avance ou en retard ne doit pas fausser l'attente.
    return Date.now() - Math.min(Math.max(0, waited), NO_SHOW_MS);
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  const waited = now - since;
  const absent = useMutation({
    mutationFn: () => api.post<Ride>(`/rides/${ride.id}/cancel`, { reason: 'Client absent' }),
    onSuccess: (after) => {
      keepRide(after);
      useShown.getState().hide();
    },
  });
  const left = Math.max(0, Math.ceil((NO_SHOW_MS - waited) / 1_000));
  return (
    <View style={styles.wait}>
      <Checker progress={waited / NO_SHOW_MS} label="Temps d’attente du client" />
      <Text as="small" tone="muted">
        {left > 0
          ? `Le client est prévenu. Attendez-le encore ${Math.floor(left / 60)} min ${String(left % 60).padStart(2, '0')}.`
          : 'Vous avez assez attendu. Appelez-le une dernière fois, ou repartez.'}
      </Text>
      {absent.isError && <Notice tone="danger">{messageOf(absent.error)}</Notice>}
      {left === 0 && (
        <Button kind="danger" label="Client absent, je repars" busy={absent.isPending} onPress={() => absent.mutate()} />
      )}
    </View>
  );
}

/** Rendre la course : elle repart chercher un autre chauffeur, le client ne la perd pas. */
function Release({ ride }: { ride: Ride }) {
  const [asking, setAsking] = useState(false);
  const release = useMutation({
    mutationFn: (reason: string) => api.post(`/driver/rides/${ride.id}/release`, { reason }),
    onSuccess: () => {
      setAsking(false);
      useShown.getState().hide();
      queries.setQueryData(keys.active, null);
    },
  });
  return (
    <>
      <Button kind="plain" label="Rendre la course" onPress={() => setAsking(true)} style={styles.grow} />
      <Ask open={asking} title="Rendre cette course ?" onClose={() => setAsking(false)}>
        <Text tone="muted">Un autre chauffeur sera appelé tout de suite.</Text>
        {release.isError && <Notice tone="danger">{messageOf(release.error)}</Notice>}
        {['Panne ou crevaison', 'Route bloquée', 'Le client me le demande'].map((reason) => (
          <Button
            key={reason}
            kind="plain"
            label={reason}
            busy={release.isPending && release.variables === reason}
            disabled={release.isPending}
            onPress={() => release.mutate(reason)}
          />
        ))}
        <Button label="Garder la course" onPress={() => setAsking(false)} />
      </Ask>
    </>
  );
}

/** Fin de course : la somme à encaisser, en très grand. */
export function CollectSheet({ ride, onHeight }: { ride: Ride } & OnHeight) {
  const { hide } = useShown();
  const paid = ride.status === 'completed';
  const price = ride.price ?? ride.estimate;
  return (
    <Sheet
      onHeight={onHeight}
      lamp={paid ? { state: 'on', label: 'À encaisser' } : { state: 'off', label: 'Annulée' }}
      board={
        <View style={styles.collect}>
          {paid && <Meter amount={price} caption="En espèces, tout est à vous" />}
          <Button label={paid ? 'C’est encaissé' : 'Compris'} onPress={hide} testID="encaisser" style={styles.grow} />
        </View>
      }
    >
      <Text as="title">
        {paid ? `${ride.client?.name.split(' ')[0] ?? 'Le client'} vous doit ${francs(price)}` : 'Course annulée'}
      </Text>
      <Text tone="muted">
        {!paid
          ? ride.cancelledBy === 'client'
            ? `Le client a annulé${ride.cancelReason ? ` : « ${ride.cancelReason} »` : ''}. Vous êtes de nouveau libre.`
            : 'Cette course est arrêtée. Vous êtes de nouveau libre.'
          : ride.drivenMeters === null
            ? 'La distance n’a pas pu être mesurée : c’est le prix annoncé.'
            : `${distance(ride.drivenMeters)} mesurés sur la route. Prix annoncé : ${francs(ride.estimate)}.`}
      </Text>
      <Ends from={{ label: ride.pickup.label }} to={{ label: ride.dropoff.label }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  board: { gap: space.md },
  numbers: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  head: { flexDirection: 'row', gap: space.md },
  who: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  grow: { flexGrow: 1 },
  note: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  noteText: { flex: 1 },
  wait: { gap: space.sm },
  collect: { flexDirection: 'row', alignItems: 'center', gap: space.lg, flexWrap: 'wrap' },
});
