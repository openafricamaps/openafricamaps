import type { Ride } from '@contract';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { IconButton } from '@/design/button';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { distance } from '@/lib/format';
import { useVoice, type Guidance } from '@/lib/guidance';
import { arrowAngle, orderOf } from '@/lib/orders';

/** Le panneau du haut : la prochaine manœuvre, en grand, lisible d'un coup d'œil. */
export function GuidanceBoard({ guidance, ride }: { guidance: Guidance; ride: Ride }) {
  const colors = useColors();
  const voice = useVoice();
  const { state, failed } = guidance;
  const maneuver = state?.nextManeuver;
  const goal = ride.status === 'assigned' ? 'le client' : ride.dropoff.label;

  const text = failed
    ? 'Le guidage ne répond pas. Suivez la carte, ou réessayez.'
    : !state || state.status === 'starting'
      ? 'Calcul du chemin…'
      : state.isRerouting
        ? 'Nouveau chemin…'
        : state.status === 'arrived'
          ? ride.status === 'assigned'
            ? 'Vous êtes devant le client'
            : `Vous êtes arrivé : ${goal}`
          : (maneuver ? orderOf(maneuver, goal) : `Continuez vers ${goal}`);
  const meters = !failed && !state?.isRerouting && state?.status === 'navigating' ? state.distanceToNextManeuverMeters : null;

  return (
    <View style={[styles.board, { backgroundColor: colors.board, borderColor: colors.boardLine }]}>
      <View style={styles.arrow} aria-hidden>
        <Svg
          width={44}
          height={44}
          viewBox="0 0 44 44"
          style={{ transform: [{ rotate: `${maneuver ? arrowAngle(maneuver) : 0}deg` }] }}
        >
          <Path d="M22 5L36 21H27v18H17V21H8z" fill={colors.taxi} />
        </Svg>
      </View>
      <View style={styles.text} accessible accessibilityLiveRegion="polite">
        {meters !== null && (
          <Text as="title" tone="taxi">
            {distance(Math.max(10, meters))}
          </Text>
        )}
        <Text as="strong" tone="onBoard" numberOfLines={3}>
          {text}
        </Text>
      </View>
      {failed ? (
        <IconButton onBoard icon="retry" label="Redemander le chemin" onPress={guidance.retry} />
      ) : (
        <IconButton
          onBoard
          icon={voice.on ? 'sound' : 'mute'}
          label={voice.on ? 'Couper la voix' : 'Remettre la voix'}
          onPress={voice.toggle}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.md,
    minHeight: 84,
  },
  arrow: { width: 44 },
  text: { flex: 1 },
});
