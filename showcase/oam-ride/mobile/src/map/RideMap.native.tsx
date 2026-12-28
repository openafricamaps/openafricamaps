import type { Line, Point } from '@contract';
import { Marker } from '@maplibre/maplibre-react-native';
import { OamMap, type OamLine, type OamMapController } from '@openafricamaps/react-native';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/design/theme';
import { oam } from '@/lib/oam';
import { CREDITS_BOTTOM, MARGINS, MeDot, Pin, VehicleTop } from './marks';
import { useMapWatch } from './trouble';
import type { RideMapProps } from './types';
import { useGlide } from './use-glide';
import { viewKey } from './view-key';

const lngLat = ({ latitude, longitude }: Point): [number, number] => [longitude, latitude];

/** La carte sur Android et iOS : `OamMap` du SDK React Native. */
export function RideMap({
  center,
  zoom = 14,
  view,
  route,
  approach,
  pickup,
  dropoff,
  vehicle,
  me,
  onPress,
  onUserMove,
  offlineStyle,
  ref,
}: RideMapProps) {
  const { colors, dark, still } = useTheme();
  const map = useRef<OamMapController>(null);
  const [ready, setReady] = useState(false);
  useMapWatch(ready);
  const moving = useGlide(vehicle);
  /** Le haut de la carte : le véhicule tourne avec elle. */
  const bearing = view && 'follow' in view ? (view.heading ?? 0) : 0;
  const durationMs = still ? 0 : 700;

  useImperativeHandle(ref, () => ({
    moveTo: (point, to) => void map.current?.moveTo(point, { zoom: to ?? 16, durationMs }),
    center: async () => {
      const bounds = await map.current?.visibleBounds();
      if (!bounds) return null;
      const [west, south, east, north] = bounds;
      return { latitude: (south + north) / 2, longitude: (west + east) / 2 };
    },
  }));

  // Changer d'état change la hauteur de la feuille, donc celle de la carte.
  const [height, setHeight] = useState(0);
  const key = viewKey(view);
  useEffect(() => {
    if (!ready || !view || height === 0) return;
    if ('fit' in view) {
      void map.current?.fit(view.fit, { padding: MARGINS, durationMs });
      return;
    }
    const heading = view.heading ?? 0;
    void map.current?.moveTo(view.follow, {
      zoom: view.zoom ?? 16,
      bearing: heading,
      tilt: view.heading === undefined ? 0 : 45,
      durationMs,
    });
    // `key` résume `view`, dont l'objet change à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready, height]);

  const lines = useMemo(() => {
    // Le bord d'encre sous le jaune : le trajet se voit en plein soleil.
    const drawn = (id: string, points: Line, color: string, width: number): OamLine => ({ id, points, color, width });
    return [
      ...(route ? [drawn('route-edge', route, colors.routeEdge, 9), drawn('route', route, colors.route, 5)] : []),
      ...(approach ? [drawn('approach-edge', approach, colors.routeEdge, 7), drawn('approach', approach, colors.surface, 3)] : []),
    ];
  }, [route, approach, colors]);

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent }) => setHeight(Math.round(nativeEvent.layout.height))}
    >
      <OamMap
        ref={map}
        client={oam}
        center={center}
        zoom={zoom}
        lang="fr"
        theme={dark ? 'dark' : 'light'}
        mapStyle={offlineStyle ?? undefined}
        lines={lines}
        onReady={() => setReady(true)}
        onPress={onPress}
        onUserMove={onUserMove}
        creditsStyle={styles.credits}
        style={StyleSheet.absoluteFill}
      >
        {me && (
          <Marker id="me" lngLat={lngLat(me)}>
            <View collapsable={false}>
              <MeDot />
            </View>
          </Marker>
        )}
        {pickup && (
          <Marker id="pickup" lngLat={lngLat(pickup)} anchor="bottom">
            <View collapsable={false}>
              <Pin end="pickup" />
            </View>
          </Marker>
        )}
        {dropoff && (
          <Marker id="dropoff" lngLat={lngLat(dropoff)} anchor="bottom">
            <View collapsable={false}>
              <Pin end="dropoff" />
            </View>
          </Marker>
        )}
        {moving && (
          <Marker id="vehicle" lngLat={lngLat(moving.point)}>
            <View collapsable={false} style={{ transform: [{ rotate: `${(moving.heading ?? 0) - bearing}deg` }] }}>
              <VehicleTop kind={moving.kind} />
            </View>
          </Marker>
        )}
      </OamMap>
    </View>
  );
}

// À gauche, le lumignon de la feuille les couvrirait : on les met à droite. Le
// SDK les pose avec `start` : sans `auto`, les deux côtés tirent et le cadre s'étire.
const styles = StyleSheet.create({ credits: { start: 'auto', end: 8, bottom: CREDITS_BOTTOM } });
