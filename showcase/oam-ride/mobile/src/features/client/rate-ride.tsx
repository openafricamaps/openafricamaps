import type { Ride } from '@contract';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Notice } from '@/design/feedback';
import { Field } from '@/design/field';
import { Icon } from '@/design/icon';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space, touch } from '@/design/tokens';
import { messageOf } from '@/lib/api';
import { keepRide } from '@/lib/queries';
import { api } from '@/state/session';

const WORDS = ['', 'Très mauvaise', 'Mauvaise', 'Correcte', 'Bonne', 'Excellente'];

export function RateRide({ ride }: { ride: Ride }) {
  const colors = useColors();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const rate = useMutation({
    mutationFn: () => api.post<Ride>(`/rides/${ride.id}/rating`, { stars, comment: comment || null }),
    onSuccess: keepRide,
  });

  if (ride.rating) {
    return (
      <View style={styles.thanks} accessible accessibilityLabel={`Votre note : ${ride.rating.stars} sur 5. Merci.`}>
        <Icon name="done" size={22} color={colors.good} bold />
        <Text as="strong">{`Merci. Vous avez mis ${ride.rating.stars} sur 5.`}</Text>
      </View>
    );
  }
  const name = ride.driver!.name.split(' ')[0];
  return (
    <View style={styles.box}>
      <Text as="heading">{`Comment était la course avec ${name} ?`}</Text>
      <View style={styles.stars} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: stars === value }}
            accessibilityLabel={`${value} sur 5, ${WORDS[value]!.toLocaleLowerCase('fr')}`}
            testID={`note-${value}`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              setStars(value);
            }}
            style={styles.star}
          >
            <Icon
              name="star"
              size={36}
              bold={value <= stars}
              color={value <= stars ? colors.text : colors.outline}
            />
          </Pressable>
        ))}
      </View>
      {stars > 0 && (
        <>
          <Text as="label" tone="muted">
            {WORDS[stars]}
          </Text>
          <Field
            label="Un mot de plus, si vous voulez"
            value={comment}
            onChangeText={setComment}
            maxLength={200}
            multiline
          />
          {rate.isError && <Notice tone="danger">{messageOf(rate.error)}</Notice>}
          <Button label="Envoyer ma note" busy={rate.isPending} onPress={() => rate.mutate()} testID="noter" />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  stars: { flexDirection: 'row', marginLeft: -6 },
  star: { minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
  thanks: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
