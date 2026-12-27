import type { VehicleKind } from '@contract';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useColors } from './theme';

/** Moto-taxi ou taxi, vus de profil. Dessinés pour l'application. */
export function VehicleArt({ kind, width = 84 }: { kind: VehicleKind; width?: number }) {
  const colors = useColors();
  const ink = colors.text;
  const paint = colors.taxi;
  const glass = colors.surface;
  const line = { stroke: ink, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  return (
    <View aria-hidden>
      <Svg width={width} height={width / 1.75} viewBox="0 0 112 64">
        {kind === 'car' ? (
          <>
            <Rect x={46} y={3} width={20} height={9} rx={2.5} fill={paint} {...line} />
            <Path
              d="M8 47v-9c0-4 3-7 7-8l16-3 10-12c2-2 4-3 7-3h20c3 0 6 1 8 4l9 12 14 3c4 1 6 4 6 8v8z"
              fill={paint}
              {...line}
            />
            <Path d="M36 28l8-10c1-1 2-2 4-2h7v12z" fill={glass} {...line} />
            <Path d="M61 16h7c2 0 4 1 5 3l6 9H61z" fill={glass} {...line} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Rect key={i} x={36 + i * 7} y={i % 2 ? 37 : 33} width={7} height={4} fill={ink} />
            ))}
            <Circle cx={29} cy={48} r={10} fill={ink} />
            <Circle cx={29} cy={48} r={4} fill={glass} />
            <Circle cx={83} cy={48} r={10} fill={ink} />
            <Circle cx={83} cy={48} r={4} fill={glass} />
          </>
        ) : (
          <>
            <Path d="M27 46L42 33h26l9 13" fill="none" {...line} strokeWidth={4} />
            <Path d="M77 12l8 34" fill="none" {...line} strokeWidth={4} />
            <Path d="M70 11h9" fill="none" {...line} strokeWidth={4} />
            <Path d="M46 24c2-5 7-7 13-7h8c4 0 7 2 9 6l2 8c-10 4-22 4-31 1z" fill={paint} {...line} />
            <Path d="M14 27c0-3 2-4 5-4h25c3 0 5 2 5 5v3H24c-6 0-10-1-10-4z" fill={ink} />
            <Path d="M44 34h22l-3 12H48z" fill={ink} />
            <Path d="M78 18h7l2 7h-7z" fill={paint} {...line} strokeWidth={2.5} />
            <Path d="M18 44c3-6 10-9 17-7" fill="none" {...line} />
            <Circle cx={27} cy={48} r={12} fill="none" stroke={ink} strokeWidth={5} />
            <Circle cx={27} cy={48} r={2.5} fill={ink} />
            <Circle cx={86} cy={48} r={12} fill="none" stroke={ink} strokeWidth={5} />
            <Circle cx={86} cy={48} r={2.5} fill={ink} />
          </>
        )}
      </Svg>
    </View>
  );
}
