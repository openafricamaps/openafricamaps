import type { Point } from '@contract';
import { createOamAttributionControl } from '@openafricamaps/sdk';
import { OamMap } from '@openafricamaps/sdk/map';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type HostInstance } from 'react-native';
import { useTheme } from '@/design/theme';
import { oam } from '@/lib/oam';
import { CREDITS_BOTTOM, MARGINS, MeDot, Pin, PIN, VehicleTop } from './marks';
import { useMapWatch } from './trouble';
import type { RideMapProps } from './types';
import { useGlide } from './use-glide';
import { viewKey } from './view-key';

type MapLibre = NonNullable<OamMap['maplibre']>;

/**
 * La carte sur le web : `OamMap` du SDK JavaScript. Elle sert la démonstration
 * et les tests ; un téléphone prend `RideMap.native.tsx`.
 */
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
  ref,
}: RideMapProps) {
  const { colors, dark, still } = useTheme();
  const box = useRef<HostInstance>(null);
  const opening = useRef({ center, zoom, dark });
  const handlers = useRef({ onPress, onUserMove });
  const creditsRef = useRef<ReturnType<typeof createOamAttributionControl> | null>(null);
  const [map, setMap] = useState<OamMap | null>(null);
  const [state, setState] = useState<'coming' | 'failed' | 'ready'>('coming');
  useMapWatch(state === 'ready', state === 'failed');
  const moving = useGlide(vehicle);
  const durationMs = still ? 0 : 700;

  useEffect(() => {
    handlers.current = { onPress, onUserMove };
  });

  useEffect(() => {
    const drawn = new OamMap(box.current as unknown as HTMLElement, {
      client: oam,
      center: opening.current.center,
      zoom: opening.current.zoom,
      theme: opening.current.dark ? 'dark' : 'light',
      lang: 'fr',
      label: 'Carte de la course',
      // À gauche, le lumignon de la feuille les couvrirait : on les met à droite.
      showCredits: false,
    });
    const credits = createOamAttributionControl(oam, { theme: opening.current.dark ? 'dark' : 'light' });
    drawn.maplibre?.addControl(credits, 'bottom-right');
    const corner = (box.current as unknown as HTMLElement).querySelector<HTMLElement>('.maplibregl-ctrl-bottom-right');
    if (corner) corner.style.marginBottom = `${CREDITS_BOTTOM}px`;
    creditsRef.current = credits;
    drawn.on('click', (point) => handlers.current.onPress?.(point));
    drawn.on('usermove', () => handlers.current.onUserMove?.());
    drawn.on('ready', () => setState('ready'));
    // Une fois la carte là, une tuile manquante n'est pas une panne de l'écran.
    drawn.on('error', () => setState((now) => (now === 'ready' ? now : 'failed')));
    setMap(drawn);
    return () => drawn.destroy();
  }, []);

  useEffect(() => {
    map?.setTheme(dark ? 'dark' : 'light');
    creditsRef.current?.setTheme(dark ? 'dark' : 'light');
  }, [map, dark]);

  useImperativeHandle(ref, () => ({
    moveTo: (point, to) => void map?.moveTo(point, { zoom: to ?? 16, durationMs }),
    center: async () => {
      const at = map?.maplibre?.getCenter();
      return at ? { latitude: at.lat, longitude: at.lng } : null;
    },
  }));

  useEffect(() => {
    // Le bord d'encre sous le jaune : le trajet se voit en plein soleil.
    map?.setLines([
      ...(route
        ? [
            { id: 'route-edge', points: route, color: colors.routeEdge, width: 9 },
            { id: 'route', points: route, color: colors.route, width: 5 },
          ]
        : []),
      ...(approach
        ? [
            { id: 'approach-edge', points: approach, color: colors.routeEdge, width: 7 },
            { id: 'approach', points: approach, color: colors.surface, width: 3 },
          ]
        : []),
    ]);
  }, [map, route, approach, colors]);

  // Changer d'état change la hauteur de la feuille, donc celle de la carte.
  const [height, setHeight] = useState(0);
  const key = viewKey(view);
  useEffect(() => {
    if (!map || !view || height === 0) return;
    // La carte apprend sa nouvelle taille une image plus tard que l'écran.
    map.maplibre?.resize();
    if ('fit' in view) {
      void map.fit(view.fit, { padding: MARGINS, durationMs });
      return;
    }
    void map.moveTo(view.follow, {
      zoom: view.zoom ?? 16,
      bearing: view.heading ?? 0,
      tilt: view.heading === undefined ? 0 : 45,
      durationMs,
    });
    // `key` résume `view`, dont l'objet change à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map, height]);

  const engine = map?.maplibre ?? null;
  return (
    <View style={styles.fill} onLayout={({ nativeEvent }) => setHeight(Math.round(nativeEvent.layout.height))}>
      <View ref={box} style={styles.fill} />
      {engine && (
        <View style={styles.fill} pointerEvents="none">
          {me && (
            <At map={engine} point={me}>
              <MeDot />
            </At>
          )}
          {pickup && (
            <At map={engine} point={pickup} foot={PIN.height / 2 - 4}>
              <Pin end="pickup" />
            </At>
          )}
          {dropoff && (
            <At map={engine} point={dropoff} foot={PIN.height / 2 - 4}>
              <Pin end="dropoff" />
            </At>
          )}
          {moving && (
            <At map={engine} point={moving.point} heading={moving.heading ?? 0}>
              <VehicleTop kind={moving.kind} />
            </At>
          )}
        </View>
      )}
    </View>
  );
}

/**
 * Tient un dessin sur un point de la carte. Il suit chaque image de la carte
 * sans repasser par React, qui serait en retard sur le doigt.
 */
function At({
  map,
  point,
  heading,
  foot = 0,
  children,
}: {
  map: MapLibre;
  point: Point;
  heading?: number;
  /** De combien le dessin est au-dessus du point. */
  foot?: number;
  children: ReactNode;
}) {
  const box = useRef<HostInstance>(null);
  const { latitude, longitude } = point;

  useEffect(() => {
    const place = () => {
      const node = box.current as unknown as HTMLElement | null;
      if (!node) return;
      const { x, y } = map.project([longitude, latitude]);
      const angle = heading === undefined ? 0 : heading - map.getBearing();
      node.style.transform = `translate(${x}px, ${y - foot}px) translate(-50%, -50%) rotate(${angle}deg)`;
    };
    place();
    map.on('move', place);
    map.on('resize', place);
    return () => {
      map.off('move', place);
      map.off('resize', place);
    };
  }, [map, latitude, longitude, heading, foot]);

  return (
    <View ref={box} style={styles.at}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  at: { position: 'absolute', left: 0, top: 0 },
});
