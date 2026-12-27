import type { Offer, Ride } from '@contract';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Checker } from '@/design/checker';
import { Notice } from '@/design/feedback';
import { Icon } from '@/design/icon';
import { Meter } from '@/design/meter';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { messageOf } from '@/lib/api';
import { distance, duration, francs } from '@/lib/format';
import { say } from '@/lib/guidance';
import { keepRide, keys, queries } from '@/lib/queries';
import { api } from '@/state/session';
import { Ends, whereabouts } from '../shared/ends';

const WINDOW_MS = 20_000;

/**
 * Temps pour répondre. L'heure du téléphone peut être fausse : on compte depuis
 * l'arrivée de la demande, et le serveur a de toute façon le dernier mot.
 */
function useRemaining(expiresAt: string): number {
  const [end] = useState(
    () => Date.now() + Math.min(WINDOW_MS, Math.max(5_000, Date.parse(expiresAt) - Date.now())),
  );
  const [left, setLeft] = useState(() => end - Date.now());
  useEffect(() => {
    const timer = setInterval(() => setLeft(Math.max(0, end - Date.now())), 500);
    return () => clearInterval(timer);
  }, [end]);
  return left;
}

/** Une demande. Le chauffeur roule peut-être : une voix la dit, et deux boutons suffisent. */
export function OfferSheet({ offer, onHeight }: { offer: Offer; onHeight: (height: number) => void }) {
  const colors = useColors();
  const left = useRemaining(offer.expiresAt);
  const seconds = Math.ceil(left / 1_000);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    say(
      `Nouvelle course. ${offer.estimate} francs. Client à ${duration(offer.approachSeconds).replace('min', 'minutes')}, ${offer.pickup.label}.`,
    );
    // Une demande se dit une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accept = useMutation({
    mutationFn: () => api.post<Ride>(`/driver/offers/${offer.id}/accept`),
    onSuccess: (ride) => {
      queries.setQueryData(keys.offer, null);
      keepRide(ride);
    },
    // Prise par un autre, ou trop tard : on laisse lire pourquoi, puis on ferme.
    onError: () => setTimeout(() => queries.setQueryData(keys.offer, null), 2_500),
  });
  const decline = useMutation({
    mutationFn: () => api.post(`/driver/offers/${offer.id}/decline`),
    onSettled: () => queries.setQueryData(keys.offer, null),
  });
  const closed = left === 0 && !accept.isPending;
  useEffect(() => {
    if (!closed) return undefined;
    const timer = setTimeout(() => queries.setQueryData(keys.offer, null), 1_500);
    return () => clearTimeout(timer);
  }, [closed]);

  return (
    <Sheet
      onHeight={onHeight}
      collapsible={false}
      lamp={{ state: 'calling', label: 'Une course' }}
      board={
        <View style={styles.board}>
          <Checker onBoard progress={left / WINDOW_MS} label={`${seconds} secondes pour répondre`} />
          <View style={styles.actions}>
            <Button
              kind="board"
              label="Refuser"
              busy={decline.isPending}
              disabled={accept.isPending}
              onPress={() => decline.mutate()}
              testID="refuser"
              style={styles.decline}
            />
            <Button
              label={closed ? 'Trop tard' : `Accepter (${seconds} s)`}
              busy={accept.isPending}
              disabled={closed || decline.isPending}
              onPress={() => accept.mutate()}
              testID="accepter"
              style={styles.accept}
            />
          </View>
        </View>
      }
    >
      <View style={styles.head}>
        <View style={styles.away}>
          <Text as="title">{`Client à ${duration(offer.approachSeconds)}`}</Text>
          <Text as="small" tone="muted">
            {`${distance(offer.approachMeters)} pour le rejoindre, puis ${distance(offer.distanceMeters)} de course, ${duration(offer.durationSeconds)}`}
          </Text>
        </View>
        <View style={[styles.price, { backgroundColor: colors.board }]}>
          <Meter amount={offer.estimate} />
        </View>
      </View>
      {accept.isError && <Notice tone="danger">{messageOf(accept.error)}</Notice>}
      <Ends
        from={{ label: offer.pickup.label, detail: whereabouts(offer.pickup) }}
        to={{ label: offer.dropoff.label, detail: whereabouts(offer.dropoff) }}
      />
      {offer.note && (
        <View style={styles.note}>
          <Icon name="note" size={20} color={colors.muted} />
          <Text as="small" style={styles.noteText}>{`« ${offer.note} »`}</Text>
        </View>
      )}
      <Text as="small" tone="muted">{`Vous gardez tout : ${francs(offer.estimate)} en espèces.`}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  board: { gap: space.md },
  actions: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  decline: { flexGrow: 1 },
  accept: { flexGrow: 2 },
  head: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  away: { flex: 1, gap: 2 },
  price: { borderRadius: 8, paddingHorizontal: space.md, paddingVertical: space.xs },
  note: { flexDirection: 'row', gap: space.sm },
  noteText: { flex: 1 },
});
