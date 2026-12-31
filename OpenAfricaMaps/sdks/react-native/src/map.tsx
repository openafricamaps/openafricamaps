import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map as MapLibreMap,
  type CameraRef,
  type MapRef,
} from '@maplibre/maplibre-react-native';
import type {
  BoundingBox,
  CoordinateInput,
  LatLng,
  OamClient,
  OamMapTheme,
} from '@openafricamaps/sdk';
import {
  createRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { isDark, palette, POSITION } from './colors';
import { OamCredits } from './credits';
import {
  boundsAround,
  lineCoordinates,
  toLngLat,
  type LineGeometry,
} from './geo';
import {
  lineShapes,
  markerShapes,
  positionShapes,
  zoneShapes,
  type OamLine,
  type OamMarker,
  type OamZone,
} from './map-shapes';
import { useMarkerImages } from './marker-icons';

export interface OamMapPadding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/** Moves the camera of an `OamMap`. Does nothing once the map is closed. */
export interface OamMapController {
  /** `bearing` is the heading at the top of the screen, in degrees. */
  moveTo(
    point: CoordinateInput,
    options?: {
      /** Default 15. */
      zoom?: number;
      bearing?: number;
      tilt?: number;
      /** Default 600 ms. */
      durationMs?: number;
    },
  ): Promise<void>;
  /** Shows all the points, away from the edges by `padding` (48 by default). */
  fit(
    points: readonly CoordinateInput[] | LineGeometry,
    options?: { padding?: number | OamMapPadding; durationMs?: number },
  ): Promise<void>;
  zoomBy(levels: number): Promise<void>;
  /** What the screen shows, `[west, south, east, north]`; null once closed. */
  visibleBounds(): Promise<BoundingBox | null>;
  /** The objects of `@maplibre/maplibre-react-native`, for what is missing here. */
  readonly maplibre: { map: MapRef | null; camera: CameraRef | null };
}

export interface OamMapProps {
  client: OamClient;
  /** `center` and `zoom` apply when the map opens; then use the controller. */
  center: CoordinateInput;
  /** Default 13. */
  zoom?: number;
  /** `white`, `grayscale` and `black` need a Protomaps basemap: see `mapStyles()`. */
  theme?: OamMapTheme;
  /** Language of the names on the map, e.g. `fr`. */
  lang?: string;
  /**
   * A MapLibre style, as JSON, shown instead of the one of the server: the
   * result of `area.style()` for a map without a network. `theme` still chooses
   * the colours of what is drawn over it.
   */
  mapStyle?: string;
  markers?: readonly OamMarker[];
  lines?: readonly OamLine[];
  zones?: readonly OamZone[];
  /** Where the user is, drawn as a dot. The map does not read the GPS itself. */
  position?: CoordinateInput | null;
  positionColor?: string;
  /**
   * The licence of the map data requires its credits: the OpenAfricaMaps icon,
   * which opens the list of the sources. Set this to false only to show
   * `OamCredits` elsewhere, clear of your own widgets.
   */
  showCredits?: boolean;
  /** Moves the credits, for instance above the navigation bar of the phone. */
  creditsStyle?: StyleProp<ViewStyle>;
  /** Called once, when the map is drawn. The `ref` gives the same controller. */
  onReady?: (controller: OamMapController) => void;
  onPress?: (point: LatLng) => void;
  onLongPress?: (point: LatLng) => void;
  /** `onPress` is not called for this press. */
  onMarkerPress?: (marker: OamMarker) => void;
  /** The user moved the map by hand: stop following their position. */
  onUserMove?: () => void;
  /** Takes the room left by its parent by default. */
  style?: StyleProp<ViewStyle>;
  /** Sources and layers of `@maplibre/maplibre-react-native`, drawn on top. */
  children?: ReactNode;
  testID?: string;
  ref?: Ref<OamMapController>;
}

const ZONES = 'oam-sdk-zones';
const LINES = 'oam-sdk-lines';
const MARKERS = 'oam-sdk-markers';
const POSITIONS = 'oam-sdk-position';

const NONE: readonly never[] = [];
/** Dark on a light colour, such as yellow, and white on the others. */
const ICON_COLOR = [
  'let',
  'rgb',
  ['to-rgba', ['to-color', ['get', 'color']]],
  [
    'case',
    [
      '>',
      [
        '+',
        ['*', 0.299, ['at', 0, ['var', 'rgb']]],
        ['*', 0.587, ['at', 1, ['var', 'rgb']]],
        ['*', 0.114, ['at', 2, ['var', 'rgb']]],
      ],
      170,
    ],
    '#241C19',
    '#FFFFFF',
  ],
] as never;
const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;

/**
 * The OpenAfricaMaps map, on Android and iOS.
 *
 * ```tsx
 * <OamMap
 *   client={oam}
 *   center={[12.6392, -8.0028]}
 *   markers={places.map((place) => ({ id: place.id, point: place.location }))}
 *   lines={route ? [{ id: 'route', points: route.geometry }] : []}
 *   onMarkerPress={(marker) => open(marker.id)}
 * />
 * ```
 */
export function OamMap({
  client,
  center,
  zoom = 13,
  theme = 'light',
  lang,
  mapStyle,
  markers = NONE,
  lines = NONE,
  zones = NONE,
  position,
  positionColor = POSITION,
  showCredits = true,
  creditsStyle,
  onReady,
  onPress,
  onLongPress,
  onMarkerPress,
  onUserMove,
  style,
  children,
  testID,
  ref,
}: OamMapProps) {
  const [{ map, camera, controller }] = useState(createController);
  // Frozen: a new object would move the camera back.
  const [opening] = useState(() => ({ center: toLngLat(center), zoom }));
  const announced = useRef(false);
  useImperativeHandle(ref, () => controller, [controller]);

  const dark = isDark(theme);
  const { ink, outline } = palette(dark);
  const zoneData = useMemo(() => zoneShapes(zones), [zones]);
  const lineData = useMemo(() => lineShapes(lines), [lines]);
  const { images, sides } = useMarkerImages(markers);
  const markerData = useMemo(
    () => markerShapes(markers, sides),
    [markers, sides],
  );
  const positionData = useMemo(
    () => positionShapes(position, positionColor),
    [position, positionColor],
  );

  return (
    <View style={[styles.fill, style]} testID={testID}>
      <MapLibreMap
        ref={map}
        style={styles.fill}
        mapStyle={mapStyle ?? client.styleUrl(theme, { lang })}
        // Replaced by the credits below, which look the same everywhere.
        attribution={false}
        logo={false}
        compass={false}
        onDidFinishLoadingStyle={() => {
          if (announced.current) return;
          announced.current = true;
          onReady?.(controller);
        }}
        onPress={({ nativeEvent }) => onPress?.(pointOf(nativeEvent.lngLat))}
        onLongPress={({ nativeEvent }) =>
          onLongPress?.(pointOf(nativeEvent.lngLat))
        }
        onRegionWillChange={({ nativeEvent }) => {
          if (nativeEvent.userInteraction) onUserMove?.();
        }}
      >
        <Camera ref={camera} initialViewState={opening} />
        <Images images={images} />
        <GeoJSONSource id={ZONES} data={zoneData}>
          <Layer
            id={ZONES}
            type="fill"
            paint={{
              'fill-color': ['get', 'color'],
              'fill-opacity': ['get', 'opacity'],
            }}
          />
          <Layer
            id={`${ZONES}-outline`}
            type="line"
            paint={{ 'line-color': ['get', 'color'], 'line-width': 2 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id={LINES} data={lineData}>
          <Layer
            id={`${LINES}-outline`}
            type="line"
            layout={ROUND}
            paint={{
              'line-color': outline,
              'line-width': ['+', ['get', 'width'], 4],
            }}
          />
          <Layer
            id={LINES}
            type="line"
            layout={ROUND}
            paint={{
              'line-color': ['get', 'color'],
              'line-width': ['get', 'width'],
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource
          id={MARKERS}
          data={markerData}
          onPress={
            onMarkerPress &&
            ((event) => {
              event.stopPropagation();
              const ids = event.nativeEvent.features.map(
                (feature) => feature.properties?.id as unknown,
              );
              const id = ids.find((one) => one !== undefined);
              const marker = markers.find((one) => one.id === id);
              if (marker) onMarkerPress(marker);
            })
          }
        >
          <Layer
            id={MARKERS}
            type="circle"
            filter={['!', ['has', 'picture']]}
            paint={{
              'circle-color': ['get', 'color'],
              'circle-radius': ['get', 'radius'],
              'circle-stroke-color': outline,
              'circle-stroke-width': 2.5,
            }}
          />
          <Layer
            id={`${MARKERS}-icon`}
            type="symbol"
            filter={['has', 'icon']}
            layout={{
              'icon-image': ['get', 'icon'],
              'icon-size': ['get', 'scale'],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
            paint={{ 'icon-color': ICON_COLOR }}
          />
          {/* Apart: one layer cannot hold both images to colour and pictures. */}
          <Layer
            id={`${MARKERS}-picture`}
            type="symbol"
            filter={['has', 'picture']}
            layout={{
              'icon-image': ['get', 'picture'],
              'icon-size': ['get', 'scale'],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
          <Layer
            id={`${MARKERS}-label`}
            type="symbol"
            layout={{
              'text-field': ['get', 'label'],
              'text-font': ['Noto Sans Medium'],
              'text-size': 13,
              'text-anchor': 'top',
              // Just under the point, whatever its size.
              'text-offset': [
                'interpolate',
                ['linear'],
                ['get', 'radius'],
                0,
                ['literal', [0, 0.28]],
                130,
                ['literal', [0, 10.28]],
              ],
              'text-optional': true,
            }}
            paint={{
              'text-color': ink,
              'text-halo-color': outline,
              'text-halo-width': 1.5,
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id={POSITIONS} data={positionData}>
          <Layer
            id={`${POSITIONS}-halo`}
            type="circle"
            paint={{
              'circle-color': ['get', 'color'],
              'circle-radius': 18,
              'circle-opacity': 0.2,
            }}
          />
          <Layer
            id={POSITIONS}
            type="circle"
            paint={{
              'circle-color': ['get', 'color'],
              'circle-radius': 7,
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 3,
            }}
          />
        </GeoJSONSource>
        {children}
      </MapLibreMap>
      {showCredits && (
        <OamCredits
          client={client}
          dark={dark}
          lang={lang}
          style={[styles.credits, creditsStyle]}
        />
      )}
    </View>
  );
}

function createController() {
  const map = createRef<MapRef>();
  const camera = createRef<CameraRef>();
  const controller: OamMapController = {
    async moveTo(point, options = {}) {
      await camera.current?.setStop({
        center: toLngLat(point),
        zoom: options.zoom ?? 15,
        bearing: options.bearing ?? 0,
        pitch: options.tilt ?? 0,
        duration: options.durationMs ?? 600,
        easing: 'ease',
      });
    },
    async fit(points, { padding = 48, durationMs = 600 } = {}) {
      const coordinates = lineCoordinates(points);
      if (coordinates.length === 0) return;
      const bounds = boundsAround(coordinates);
      if (bounds[0] === bounds[2] && bounds[1] === bounds[3]) {
        const [longitude, latitude] = coordinates[0];
        await controller.moveTo({ latitude, longitude }, { durationMs });
        return;
      }
      await camera.current?.setStop({
        bounds,
        padding:
          typeof padding === 'number'
            ? { top: padding, right: padding, bottom: padding, left: padding }
            : padding,
        duration: durationMs,
        easing: 'ease',
      });
    },
    async zoomBy(levels) {
      const zoom = await map.current?.getZoom();
      if (zoom === undefined) return;
      await camera.current?.setStop({
        zoom: zoom + levels,
        duration: 250,
        easing: 'ease',
      });
    },
    async visibleBounds() {
      return (await map.current?.getBounds()) ?? null;
    },
    get maplibre() {
      return { map: map.current, camera: camera.current };
    },
  };
  return { map, camera, controller };
}

function pointOf([longitude, latitude]: readonly [number, number]): LatLng {
  return { latitude, longitude };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  credits: { position: 'absolute', bottom: 8, start: 8 },
});
