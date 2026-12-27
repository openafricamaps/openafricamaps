import type { VehicleKind } from '@contract';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useColors } from '@/design/theme';

export const PIN = { width: 38, height: 48 } as const;
export const VEHICLE = 52;
/** Les crédits de la carte restent au-dessus du bord arrondi de la feuille. */
export const CREDITS_BOTTOM = 24;
/** Autour d'un trajet : les boutons du haut, le lumignon et la feuille en bas. */
export const MARGINS = { top: 104, right: 40, bottom: 76, left: 40 };

/** Départ : un rond, là où l'on se tient. Arrivée : le damier. */
export function Pin({ end }: { end: 'pickup' | 'dropoff' }) {
  const colors = useColors();
  return (
    <Svg width={PIN.width} height={PIN.height} viewBox="0 0 38 48">
      <Ellipse cx={19} cy={45} rx={6} ry={2.5} fill={colors.routeEdge} opacity={0.35} />
      <Path
        d="M19 44C17 37 4 30 4 18a15 15 0 0 1 30 0c0 12-13 19-15 26z"
        fill={end === 'pickup' ? colors.taxi : colors.routeEdge}
        stroke={end === 'pickup' ? colors.routeEdge : colors.taxi}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {end === 'pickup' ? (
        <Circle cx={19} cy={18} r={5.5} fill={colors.routeEdge} />
      ) : (
        <G>
          {[0, 1, 2, 3].flatMap((line) =>
            [0, 1, 2, 3].map((column) =>
              (line + column) % 2 === 0 ? (
                <Rect key={`${line}${column}`} x={11 + column * 4} y={10 + line * 4} width={4} height={4} fill={colors.taxi} />
              ) : null,
            ),
          )}
        </G>
      )}
    </Svg>
  );
}

/** Le véhicule vu du ciel, nez en haut. La carte le tourne. */
export function VehicleTop({ kind }: { kind: VehicleKind }) {
  const colors = useColors();
  const ink = colors.routeEdge;
  return (
    <Svg width={VEHICLE} height={VEHICLE} viewBox="0 0 52 52">
      <Circle cx={26} cy={26} r={25} fill={colors.taxi} opacity={0.28} />
      {kind === 'car' ? (
        <>
          <Path
            d="M18 12c1-4 4-5 8-5s7 1 8 5l1 8v18c0 5-3 7-9 7s-9-2-9-7V20z"
            fill={colors.taxi}
            stroke={ink}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <Path d="M19.5 20c4-2 9-2 13 0l-1.5 5h-10z" fill={ink} />
          <Path d="M20.5 38h11l1-4.5h-13z" fill={ink} />
          <Rect x={21} y={27.5} width={10} height={3.6} rx={1.2} fill="#FFFFFF" stroke={ink} strokeWidth={1.4} />
        </>
      ) : (
        <>
          <Path d="M16 17h20" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />
          <Rect x={23} y={6} width={6} height={12} rx={3} fill={ink} />
          <Rect x={23} y={35} width={6} height={12} rx={3} fill={ink} />
          <Path
            d="M20.5 20c0-4 2-6 5.5-6s5.5 2 5.5 6l-1 17c0 3-1.5 4-4.5 4s-4.5-1-4.5-4z"
            fill={colors.taxi}
            stroke={ink}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <Circle cx={26} cy={26} r={4.6} fill={ink} />
        </>
      )}
    </Svg>
  );
}

/** La personne, sur la carte. */
export function MeDot() {
  const colors = useColors();
  return (
    <View style={[styles.halo, { backgroundColor: `${colors.me}33` }]}>
      <View style={[styles.dot, { backgroundColor: colors.me }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  halo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: '#FFFFFF' },
});
