import {
  Children,
  isValidElement,
  useImperativeHandle,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { View } from 'react-native';

type Handler = (event: { nativeEvent: unknown }) => void;

interface Source {
  id: string;
  data: GeoJSON.FeatureCollection;
  onPress?: (event: unknown) => void;
  layers: string[];
}

/** What the last render asked of the map, and what it is told. */
export const fakeMap = {
  props: {} as Record<string, unknown>,
  camera: {} as Record<string, unknown>,
  sources: new Map<string, Source>(),
  images: {} as Record<string, unknown>,
  stops: [] as Record<string, unknown>[],
  idsIn: (source: string) =>
    fakeMap.sources.get(source)?.data.features.map(({ id }) => id),
  send(event: string, nativeEvent: unknown = null) {
    (fakeMap.props[event] as Handler)({ nativeEvent });
  },
  /** Returns whether the press stops there. */
  pressIn(source: string, features: { id?: string }[]): boolean {
    let stopped = false;
    fakeMap.sources.get(source)?.onPress?.({
      nativeEvent: {
        features: features.map((properties) => ({ properties })),
      },
      stopPropagation: () => (stopped = true),
    });
    return stopped;
  },
};

function MapView({
  ref,
  children,
  ...props
}: {
  ref?: Ref<unknown>;
  children?: ReactNode;
}) {
  // eslint-disable-next-line react-hooks/immutability
  fakeMap.props = props;
  useImperativeHandle(ref, () => ({
    getZoom: () => Promise.resolve(12),
    getBounds: () => Promise.resolve([-8.1, 12.5, -7.9, 12.7]),
  }));
  return <View>{children}</View>;
}

function Camera({ ref, ...props }: { ref?: Ref<unknown> }) {
  // eslint-disable-next-line react-hooks/immutability
  fakeMap.camera = props;
  useImperativeHandle(ref, () => ({
    setStop: (stop: Record<string, unknown>) => {
      fakeMap.stops.push(stop);
      return Promise.resolve();
    },
  }));
  return null;
}

function GeoJSONSource({
  children,
  ...source
}: Omit<Source, 'layers'> & { children?: ReactNode }) {
  fakeMap.sources.set(source.id, {
    ...source,
    layers: Children.toArray(children)
      .filter((child): child is ReactElement<{ id: string }> =>
        isValidElement(child),
      )
      .map((layer) => layer.props.id),
  });
  return null;
}

function Images({ images }: { images: Record<string, unknown> }) {
  fakeMap.images = images;
  return null;
}

export const fakeMapLibre = {
  Images,
  Map: MapView,
  Camera,
  GeoJSONSource,
  Layer: () => null,
};
