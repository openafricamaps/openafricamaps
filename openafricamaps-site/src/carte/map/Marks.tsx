import { useEffect, useMemo } from 'react';
import { feature, toLngLat } from '../lib/geo';
import { openedPack } from '../lib/offline';
import { go, useRoute } from '../lib/route';
import { loadSharedPlaces, sharedPlaces } from '../lib/shared-places';
import { favorites, hiddenMarks, markKey } from '../lib/state';
import { settings } from '../lib/oam';
import { mapBounds, theMap, touchMap, useOverlay } from './map';
import { markImageId } from './mark-images';

/** Favourites and places of the operator, on the map of every screen. */
export function Marks() {
  const { parts } = useRoute();
  const saved = favorites.use();
  const shared = sharedPlaces.use();
  const hidden = hiddenMarks.use();
  const offline = openedPack.use();
  const { apiKey } = settings.use();
  // That screen draws the same places itself, to edit them.
  const editing = parts[0] === 'admin' && parts[1] === 'lieux';
  const exploring = !parts[0] || parts[0] === 'explorer';

  useEffect(() => {
    if (offline) return;
    let complete = true;
    let timer: ReturnType<typeof setTimeout>;
    // Without an answer, the places of the last visit stay.
    const load = (bounds?: Parameters<typeof loadSharedPlaces>[0]) => loadSharedPlaces(bounds).catch(() => ({ complete: true }));
    void load().then((answer) => { complete = answer.complete; });
    const onMove = () => {
      if (complete) return;
      clearTimeout(timer);
      timer = setTimeout(() => void load(mapBounds() ?? undefined), 400);
    };
    const map = theMap();
    map?.on('moveend', onMove);
    return () => {
      clearTimeout(timer);
      map?.off('moveend', onMove);
    };
  }, [offline, apiKey]);

  const marks = useMemo(() => {
    const kept = new Set(saved.map((item) => item.placeId));
    return [
      ...(editing ? [] : shared.filter((place) => !kept.has(place.id) && !hidden.includes(markKey('place', place.group)))),
      ...saved.filter((item) => !hidden.includes(markKey('favorite', item.group))),
    ];
  }, [saved, shared, hidden, editing]);

  useOverlay(
    'marks',
    useMemo(
      () => marks.map((mark, index) => feature({ type: 'Point', coordinates: toLngLat(mark.location) }, { id: String(index), label: mark.name, icon: markImageId(mark) })),
      [marks],
    ),
    (index) => {
      const mark = marks[Number(index)];
      if (!mark) return;
      // On the other screens a mark answers a click like the map does, at its exact position.
      if (!exploring && touchMap(mark.location)) return;
      const placeId = 'id' in mark ? mark.id : mark.placeId;
      if (placeId && !offline) go(`/explorer/lieu/${encodeURIComponent(placeId)}`);
      else go(`/explorer/point/${mark.location.latitude},${mark.location.longitude}`);
    },
  );
  return null;
}
