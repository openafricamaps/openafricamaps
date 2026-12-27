import type { RideSummary } from '@contract';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/design/button';
import { Empty, Notice, SkeletonRows } from '@/design/feedback';
import { Icon } from '@/design/icon';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { messageOf } from '@/lib/api';
import { dayAndTime, francs, KIND, STATUS } from '@/lib/format';
import { useHistory } from '@/lib/queries';
import { useUser } from '@/state/session';
import { Screen } from './screen';

/** Une course, comme une ligne de carnet : où, quand, combien. */
export function RideRow({ ride, onPress }: { ride: RideSummary; onPress: () => void }) {
  const colors = useColors();
  const done = ride.status === 'completed';
  const amount = done ? francs(ride.amount) : STATUS[ride.status];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ride.from} à ${ride.to}, ${dayAndTime(ride.requestedAt)}, ${amount}`}
      onPress={onPress}
      testID="course"
      style={({ pressed }) => [
        styles.row,
        { borderColor: colors.line },
        pressed && { backgroundColor: colors.raised },
      ]}
    >
      <View style={styles.grow}>
        <Text as="strong" numberOfLines={2}>
          {ride.to}
        </Text>
        <Text as="small" tone="muted" numberOfLines={1}>{`Depuis ${ride.from}`}</Text>
        <Text as="small" tone="muted">{`${dayAndTime(ride.requestedAt)} · ${KIND[ride.kind]}`}</Text>
      </View>
      <View style={styles.end}>
        <Text as={done ? 'digits' : 'label'} tone={done ? 'text' : 'muted'}>
          {amount}
        </Text>
        {ride.stars !== null && (
          <View style={styles.stars}>
            <Icon name="star" size={14} bold />
            <Text as="small">{ride.stars}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

export function HistoryScreen() {
  const user = useUser();
  const history = useHistory();
  const rides = history.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Screen title="Mes courses" scroll={false}>
      <FlatList
        data={rides}
        keyExtractor={(ride) => ride.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <RideRow ride={item} onPress={() => router.push(`/courses/${item.id}`)} />}
        refreshing={history.isRefetching && !history.isFetchingNextPage}
        onRefresh={() => void history.refetch()}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage();
        }}
        ListEmptyComponent={
          history.isError ? (
            <Notice tone="danger" action={{ label: 'Réessayer', onPress: () => void history.refetch() }}>
              {messageOf(history.error)}
            </Notice>
          ) : history.isPending ? (
            <SkeletonRows count={6} />
          ) : (
            <View>
              <Empty title="Votre carnet est vide">
                {user?.role === 'driver'
                  ? 'Vos courses terminées s’écriront ici.'
                  : 'Vos courses s’écriront ici, avec leur prix et leur trajet.'}
              </Empty>
              {user?.role === 'client' && (
                <Button label="Commander une course" onPress={() => router.replace('/')} />
              )}
            </View>
          )
        }
        ListFooterComponent={history.isFetchingNextPage ? <SkeletonRows count={2} /> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  row: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    alignItems: 'flex-start',
  },
  grow: { flex: 1, gap: 1 },
  end: { alignItems: 'flex-end', gap: 2 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
