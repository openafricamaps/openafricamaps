import { useEffect, useMemo, useState } from 'react';
import type { Position } from 'geojson';
import { SearchField } from '../components/SearchField';
import { Button, Chip, Failure, FallbackNotice, Field, Loading, ModePicker, Notice, Page, Section, Tabs } from '../components/ui';
import { boundsOf, circle, feature, toLngLat, type LatLng } from '../lib/geo';
import { distance, number, plural } from '../lib/format';
import { categoryLabel } from '../lib/labels';
import { oam } from '../lib/oam';
import { has, service } from '../lib/service';
import { travelMode } from '../lib/state';
import { useAsync } from '../lib/useAsync';
import { mapCenter, showBounds, useMapClick, useOverlay, usePins } from '../map/map';
import { tr } from '../lib/i18n';

type Shape = 'time' | 'circle' | 'drawing';
const MINUTES = [5, 10, 15, 20, 30, 45, 60];
const MAX_CONTOURS = 5;

export function Zones() {
  const byTime = has('isochrone', service.use());
  const [chosen, setShape] = useState<Shape>('time');
  const shape = chosen === 'time' && !byTime ? 'circle' : chosen;
  const [center, setCenter] = useState<{ name: string; point: LatLng } | null>(null);
  const [minutes, setMinutes] = useState([5, 10, 15]);
  const [counted, setCounted] = useState(10);
  const [radius, setRadius] = useState(1000);
  const [corners, setCorners] = useState<LatLng[]>([]);
  const { mode } = travelMode.use();

  const reach = useAsync(
    shape === 'time' && center && minutes.length
      ? () => oam().isochrone({ center: center.point, contours: minutes, mode }).then(({ data, meta }) => ({ features: data.features, fallback: meta.modeFallback }))
      : null,
    [shape, center, minutes.join(), mode],
  );
  const contours = shape === 'time' && center ? (reach.data?.features ?? []) : [];
  const selected = contours.find((item) => item.properties.minutes === counted) ?? contours.at(-1);

  const zone: Position[][] | null = useMemo(() => {
    if (shape === 'circle') return center ? circle(center.point, radius) : null;
    if (shape === 'drawing') return corners.length >= 3 ? [[...corners, corners[0]].map(toLngLat)] : null;
    return selected?.geometry?.coordinates ?? null;
  }, [shape, center, radius, corners, selected]);

  useMapClick((point) => {
    if (shape === 'drawing') setCorners((all) => [...all, point]);
    else setCenter({ name: tr('Point on the map', 'Point sur la carte'), point });
  });
  useOverlay(
    'zones',
    useMemo(() => {
      if (shape === 'time') {
        // The widest first, so that the closest stays on top.
        return [...contours].reverse().flatMap((item) =>
          item.geometry
            ? [feature(item.geometry, { id: String(item.properties.minutes), opacity: item === selected ? 0.3 : 0.12, width: item === selected ? 3 : 1.5 })]
            : [],
        );
      }
      const outline = shape === 'drawing' && corners.length === 2 ? [feature({ type: 'LineString', coordinates: corners.map(toLngLat) }, { dashed: true })] : [];
      return [...outline, ...(zone ? [feature({ type: 'Polygon', coordinates: zone })] : []), ...(shape === 'drawing' ? corners.map((corner) => feature({ type: 'Point', coordinates: toLngLat(corner) }, { color: 'ink', radius: 5 })) : [])];
    }, [shape, contours, selected, corners, zone]),
    shape === 'time' ? (id) => setCounted(Number(id)) : undefined,
  );
  usePins(center && shape !== 'drawing' ? [{ id: 'center', point: center.point, title: center.name, tone: 'ink' }] : [], (_, point) => setCenter({ name: tr('Point on the map', 'Point sur la carte'), point }));

  useEffect(() => {
    if (reach.data) showBounds(boundsOf(reach.data.features.map((item) => item.geometry)));
  }, [reach.data]);
  useEffect(() => {
    if (shape === 'circle' && center) showBounds(boundsOf([{ type: 'Polygon', coordinates: circle(center.point, radius) }]));
  }, [shape, center, radius]);

  const toggle = (value: number) =>
    setMinutes((all) => (all.includes(value) ? all.filter((item) => item !== value) : [...all, value].sort((a, b) => a - b)));

  return (
    <Page title="Zones">
      <Tabs<Shape>
        label={tr('Shape of the zone', 'Forme de la zone')} value={shape} onChange={setShape}
        options={[...(byTime ? [{ id: 'time' as const, label: tr('Travel time', 'Temps de trajet') }] : []), { id: 'circle', label: tr('Circle', 'Cercle') }, { id: 'drawing', label: tr('Drawing', 'Dessin') }]}
      />
      {shape !== 'drawing' && (
        <>
          <SearchField label={tr('Center of the zone', 'Centre de la zone')} placeholder={tr('Center of the zone', 'Centre de la zone')} value={center?.name ?? ''} withPosition onPick={(found) => setCenter({ name: found.title, point: found.point })} onClear={() => setCenter(null)} />
          {!center && (
            <div className="stack">
              <p className="hint">{tr('Look for a place or tap the map.', 'Cherchez un lieu ou touchez la carte.')}</p>
              <Button onClick={() => setCenter({ name: tr('Center of the map', 'Centre de la carte'), point: mapCenter() })}>{tr('Take the center of the map', 'Prendre le centre de la carte')}</Button>
            </div>
          )}
        </>
      )}
      {shape === 'time' && (
        <>
          <ModePicker value={mode} onChange={(next) => travelMode.set({ mode: next })} />
          <div className="field">
            <span className="field-label" id="minutes">{tr('Times in minutes (5 at most)', 'Durées en minutes (5 au plus)')}</span>
            <div className="chips" role="group" aria-labelledby="minutes">
              {MINUTES.map((value) => (
                <Chip key={value} on={minutes.includes(value)} disabled={!minutes.includes(value) && minutes.length >= MAX_CONTOURS} onClick={() => toggle(value)}>{value}</Chip>
              ))}
            </div>
          </div>
          {reach.error && <Failure text={reach.error} retry={reach.reload} />}
          {reach.loading && <Loading text={tr('Computing the zone', 'Calcul de la zone')} />}
          <FallbackNotice fallback={reach.data?.fallback} />
          {contours.some((item) => !item.properties.reachable) && <Notice>{tr('Some times are too short to reach a road.', 'Certaines durées sont trop courtes pour atteindre une route.')}</Notice>}
          {selected && contours.length > 1 && (
            <Tabs
              label={tr('Zone to count', 'Zone à compter')} value={String(selected.properties.minutes)} onChange={(value) => setCounted(Number(value))}
              options={contours.map((item) => ({ id: String(item.properties.minutes), label: `${item.properties.minutes} min` }))}
            />
          )}
        </>
      )}
      {shape === 'circle' && (
        <Field label={tr(`Radius: ${distance(radius)}`, `Rayon : ${distance(radius)}`)}>
          <input type="range" min={250} max={10_000} step={250} value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
        </Field>
      )}
      {shape === 'drawing' && (
        <div className="stack">
          <p className="hint">{tr('Tap the map to put each corner of the zone.', 'Touchez la carte pour poser chaque coin de la zone.')}</p>
          <div className="row">
            <Button disabled={corners.length === 0} onClick={() => setCorners((all) => all.slice(0, -1))}>{tr('Remove the last one', 'Enlever le dernier')}</Button>
            <Button look="plain" disabled={corners.length === 0} onClick={() => setCorners([])}>{tr('Clear', 'Effacer')}</Button>
          </div>
        </div>
      )}
      {zone && <Census zone={zone} around={shape === 'circle' && center ? { center: center.point, radius } : null} />}
    </Page>
  );
}

/** What is inside the zone, by category. */
function Census({ zone, around }: { zone: Position[][]; around: { center: LatLng; radius: number } | null }) {
  const key = JSON.stringify(around ?? zone);
  const count = useAsync(
    () =>
      oam()
        .aggregatePlaces(
          around
            ? { center: around.center, radiusMeters: around.radius }
            : { polygon: { type: 'Polygon', coordinates: zone as [number, number][][] } },
        )
        .then((answer) => answer.data),
    [key],
  );
  if (count.error) return <Failure text={count.error} retry={count.reload} />;
  if (!count.data) return <Loading text={tr('Counting the places', 'Comptage des lieux')} />;
  const { total, categories } = count.data;
  const most = Math.max(1, ...categories.map((item) => item.count));
  return (
    <Section title={tr(`${plural(total, 'place')} in the zone`, `${plural(total, 'lieu', 'lieux')} dans la zone`)}>
      {total === 0 && <Notice>{tr('No known place in this zone.', 'Aucun lieu connu dans cette zone.')}</Notice>}
      <ul className="bars">
        {categories.map((item) => (
          <li key={item.slug ?? 'none'}>
            <span>{categoryLabel(item.slug, item.name)}</span>
            <span className="value">{number(item.count)}</span>
            <span className="bar" style={{ width: `${(item.count / most) * 100}%` }} aria-hidden />
          </li>
        ))}
      </ul>
    </Section>
  );
}
