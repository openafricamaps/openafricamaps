import type { EarningsDay } from '@contract';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { IconButton } from '@/design/button';
import { Empty, Notice, SkeletonRows } from '@/design/feedback';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space, touch } from '@/design/tokens';
import { messageOf } from '@/lib/api';
import { francs, plural } from '@/lib/format';
import { useEarnings } from '@/lib/queries';
import { RideRow } from '../shared/history';
import { Screen } from '../shared/screen';

const DAY_MS = 86_400_000;
/** « 2026-12-26 » est une date de Bamako : on la lit en UTC pour qu'elle reste la même. */
const parse = (day: string) => new Date(`${day}T00:00:00Z`);
const shift = (day: string, days: number) =>
  new Date(parse(day).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  parse(day).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' });

export function EarningsScreen() {
  const colors = useColors();
  const [week, setWeek] = useState<string>();
  const { data, isError, error, refetch, isPending } = useEarnings(week);
  const [picked, setPicked] = useState<string | null>(null);
  const thisWeek = !data || shift(data.week.from, 6) >= data.today.day;
  const day = data?.week.days.find((one) => one.day === picked);
  const shown = day ?? (data && { amount: data.week.amount, rides: data.week.rides });

  const move = (days: number) => {
    if (!data) return;
    setPicked(null);
    setWeek(shift(data.week.from, days));
  };

  return (
    <Screen title="Mes revenus">
      {isError ? (
        <Notice tone="danger" action={{ label: 'Réessayer', onPress: () => void refetch() }}>
          {messageOf(error)}
        </Notice>
      ) : isPending || !data ? (
        <SkeletonRows />
      ) : (
        <>
          <View style={[styles.board, { backgroundColor: colors.board }]}>
            <View style={styles.week}>
              <IconButton onBoard icon="back" label="Semaine précédente" onPress={() => move(-7)} />
              <Text as="label" tone="onBoard" center style={styles.grow}>
                {day
                  ? label(day.day, { weekday: 'long', day: 'numeric', month: 'long' })
                  : thisWeek
                    ? 'Cette semaine'
                    : `Semaine du ${label(data.week.from, { day: 'numeric', month: 'long' })}`}
              </Text>
              {thisWeek ? (
                <View style={{ width: touch.min }} />
              ) : (
                <IconButton onBoard icon="next" label="Semaine suivante" onPress={() => move(7)} />
              )}
            </View>
            <View accessible style={styles.total}>
              <Text as="meter" tone="taxi" center>
                {francs(shown!.amount)}
              </Text>
              <Text as="small" tone="boardMuted" center>
                {plural(shown!.rides, 'course')}
              </Text>
            </View>
            <Week days={data.week.days} today={data.today.day} picked={picked} onPick={setPicked} />
          </View>
          <Text as="heading">{thisWeek ? 'Vos courses de la semaine' : 'Courses de cette semaine-là'}</Text>
          {data.rides.length === 0 ? (
            <Empty title="Aucune course">Allumez votre lumignon : les courses terminées s’ajoutent ici.</Empty>
          ) : (
            <View>
              {data.rides.map((ride) => (
                <RideRow key={ride.id} ride={ride} onPress={() => router.push(`/courses/${ride.id}`)} />
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const PLOT = 116;

/** Sept barres : la semaine, et le jour que l'on touche. */
function Week({
  days,
  today,
  picked,
  onPick,
}: {
  days: EarningsDay[];
  today: string;
  picked: string | null;
  onPick: (day: string | null) => void;
}) {
  const colors = useColors();
  const top = Math.max(1, ...days.map((day) => day.amount));
  return (
    <View style={styles.bars}>
      {days.map((day) => {
        const chosen = picked === day.day;
        const strong = picked ? chosen : true;
        const height = Math.max(3, Math.round((day.amount / top) * PLOT));
        return (
          <Pressable
            key={day.day}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={`${label(day.day, { weekday: 'long' })}, ${francs(day.amount)}, ${plural(day.rides, 'course')}`}
            onPress={() => onPick(chosen ? null : day.day)}
            style={styles.column}
          >
            <View style={styles.plot}>
              <View
                style={[
                  styles.bar,
                  { height, backgroundColor: day.amount && strong ? colors.taxi : colors.boardLine },
                ]}
              />
            </View>
            <Text
              as="small"
              tone={day.day === today || chosen ? 'taxi' : 'boardMuted'}
              maxFontSizeMultiplier={1.3}
              center
            >
              {label(day.day, { weekday: 'short' }).slice(0, 3)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { borderRadius: radius.card, padding: space.md, gap: space.md },
  week: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  total: { gap: 2 },
  bars: { flexDirection: 'row', gap: 2 },
  column: { flex: 1, minHeight: touch.min, gap: space.xs },
  plot: { height: PLOT, justifyContent: 'flex-end', paddingHorizontal: 5 },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});
