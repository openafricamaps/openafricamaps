import type { Quote, QuoteOption, Ride } from '@contract';
import { useMutation, type UseQueryResult } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Notice, Skeleton } from '@/design/feedback';
import { Field } from '@/design/field';
import { Icon } from '@/design/icon';
import { Meter } from '@/design/meter';
import { Sheet } from '@/design/sheet';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { VehicleArt } from '@/design/vehicle';
import { ApiError, messageOf } from '@/lib/api';
import { distance, duration, francs, KIND } from '@/lib/format';
import { keepRide } from '@/lib/queries';
import { api } from '@/state/session';
import { useTrip } from '@/state/trip';
import { Ends, whereabouts } from '../shared/ends';
import { useStart } from './where-sheet';

/** Moto ou voiture, le prix de chacune, et le compteur en bas avec l'action. */
export function OrderSheet({
  quote,
  option,
  onHeight,
}: {
  quote: UseQueryResult<Quote>;
  option: QuoteOption | undefined;
  onHeight: (height: number) => void;
}) {
  const trip = useTrip();
  const start = useStart();
  const [noting, setNoting] = useState(trip.note !== '');
  const order = useMutation({
    mutationFn: (quoteId: string) => api.post<Ride>('/rides', { quoteId, note: trip.note || null }),
    onSuccess: (ride) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      keepRide(ride);
      trip.clear();
    },
    onError: (error) => {
      // Le prix a vieilli pendant que le client hésitait : on en demande un autre.
      if (error instanceof ApiError && error.code === 'QUOTE_EXPIRED') void quote.refetch();
    },
  });

  const data = quote.data;
  const { dropoff } = trip;
  if (!dropoff) return null;
  const arrival = data?.dropoff ?? { label: dropoff.name ?? 'Point choisi sur la carte', ...dropoff };
  const expired = order.error instanceof ApiError && order.error.code === 'QUOTE_EXPIRED';

  return (
    <Sheet
      onHeight={onHeight}
      lamp={
        option
          ? { state: 'on', label: KIND[option.kind] }
          : quote.isError && !quote.isFetching
            ? { state: 'off', label: 'Pas de prix' }
            : { state: 'calling', label: 'Prix…' }
      }
      board={
        option ? (
          <View style={styles.board}>
            <View style={styles.price}>
              <Meter amount={option.fare.amount} caption={option.fare.night ? 'Prix estimé, de nuit' : 'Prix estimé'} />
            </View>
            <Button
              label="Commander"
              testID="commander"
              busy={order.isPending}
              disabled={quote.isFetching}
              onPress={() => order.mutate(option.id)}
              style={styles.order}
            />
          </View>
        ) : null
      }
    >
      {/* En haut : plus bas, la planche de bord la couvrirait. */}
      {order.isError && (
        <Notice tone="danger">
          {expired ? 'Le prix avait expiré. En voici un nouveau : vérifiez-le, puis commandez.' : messageOf(order.error)}
        </Notice>
      )}

      <Ends
        from={data ? { label: data.pickup.label, detail: whereabouts(data.pickup) } : start}
        to={{ label: arrival.label ?? '', detail: whereabouts(arrival) }}
        onFrom={() => router.push('/recherche?pour=pickup')}
        onTo={() => router.push('/recherche?pour=dropoff')}
      />

      {quote.isError ? (
        <Notice
          tone="danger"
          action={
            quote.error instanceof ApiError && quote.error.status < 500 && quote.error.status > 0
              ? { label: 'Changer de destination', onPress: () => router.push('/recherche?pour=dropoff') }
              : { label: 'Réessayer', onPress: () => void quote.refetch() }
          }
        >
          {messageOf(quote.error)}
        </Notice>
      ) : !data ? (
        <View style={styles.choices} accessible accessibilityLabel="Calcul du prix">
          <Skeleton height={148} width="48%" />
          <Skeleton height={148} width="48%" />
        </View>
      ) : (
        <>
          <View style={styles.choices} accessibilityRole="radiogroup">
            {data.options.map((choice) => (
              <Choice
                key={choice.id}
                option={choice}
                chosen={choice.id === option?.id}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  trip.choose(choice.kind);
                }}
              />
            ))}
          </View>
          {option && (
            <Text as="small" tone="muted">
              {`${distance(option.distanceMeters)}, environ ${duration(option.durationSeconds)}. À payer en espèces, jamais plus de ${francs(option.fare.ceiling)}.`}
            </Text>
          )}
        </>
      )}

      {noting ? (
        <Field
          label="Note pour le chauffeur"
          placeholder="Portail bleu, en face de la mosquée"
          value={trip.note}
          onChangeText={trip.write}
          maxLength={200}
          multiline
        />
      ) : (
        <Button kind="plain" icon="note" label="Ajouter une note pour le chauffeur" onPress={() => setNoting(true)} />
      )}
    </Sheet>
  );
}

function Choice({ option, chosen, onPress }: { option: QuoteOption; chosen: boolean; onPress: () => void }) {
  const colors = useColors();
  const name = KIND[option.kind];
  const approach = option.pickupSeconds === null ? 'Aucun libre' : `À ${duration(option.pickupSeconds)}`;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={`${name}, ${francs(option.fare.amount)}, ${option.pickupSeconds === null ? 'aucun chauffeur libre pour l’instant' : `${approach} de vous`}`}
      onPress={onPress}
      testID={`choix-${option.kind}`}
      style={[
        styles.choice,
        {
          borderColor: chosen ? colors.text : colors.line,
          backgroundColor: chosen ? colors.raised : colors.surface,
        },
      ]}
    >
      <View style={styles.choiceTop}>
        <Text as="strong">{name}</Text>
        {chosen && <Icon name="done" size={20} color={colors.text} bold />}
      </View>
      <VehicleArt kind={option.kind} width={96} />
      <Text as="digits">{francs(option.fare.amount)}</Text>
      <Text as="small" tone="muted">
        {approach}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', alignItems: 'center', gap: space.lg, flexWrap: 'wrap' },
  price: { flexGrow: 1 },
  order: { flexGrow: 1, minWidth: 150 },
  choices: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  choice: {
    flex: 1,
    borderWidth: 2,
    borderRadius: radius.card,
    padding: space.md,
    gap: 2,
  },
  choiceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 24 },
});
