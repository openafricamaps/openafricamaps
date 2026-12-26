import { useMemo, useState } from 'react';
import { FileButton } from '../../components/FileButton';
import { PrefillButton } from '../../components/PrefillButton';
import { Button, Failure, FallbackNotice, Loading, ModePicker, Notice, Page, Section, toast } from '../../components/ui';
import { along, boundsOf, feature, lineLength, shift, toLngLat, type LatLng } from '../../lib/geo';
import { distance, percent, number, plural } from '../../lib/format';
import { errorText, oam } from '../../lib/oam';
import { travelMode } from '../../lib/state';
import { parseTable, pointsOf, pointsOfGpx, thin } from '../../lib/tables';
import { useAsync } from '../../lib/useAsync';
import { showBounds, useMapClick, useOverlay } from '../../map/map';
import { tr } from '../../lib/i18n';

const MAX_POINTS = 100;

export function Trace({ back }: { back: () => void }) {
  const [points, setPoints] = useState<LatLng[]>([]);
  const { mode } = travelMode.use();
  const path = thin(points, MAX_POINTS);
  const match = useAsync(
    path.length >= 2 ? () => oam().mapMatching({ path, mode }).then(({ data, meta }) => ({ ...data, fallback: meta.modeFallback, submitted: meta.submitted, matched: meta.matched })) : null,
    [points, mode],
  );
  useMapClick((point) => setPoints((all) => [...all, point]));
  useOverlay(
    'trace',
    useMemo(
      () => [
        ...(match.data?.segments ?? []).map((segment) => feature(segment.geometry, { width: 6 })),
        ...(points.length > 1 ? [feature({ type: 'LineString', coordinates: points.map(toLngLat) }, { color: 'ink', dashed: true, width: 2 })] : []),
        ...points.map((point) => feature({ type: 'Point', coordinates: toLngLat(point) }, { color: 'ink', radius: 4 })),
      ],
      [match.data, points],
    ),
  );
  const load = (next: LatLng[]) => {
    if (next.length < 2) return toast(tr('This file has no recognized journey.', 'Ce fichier ne contient pas de parcours reconnu.'));
    setPoints(next);
    showBounds(boundsOf([{ type: 'LineString', coordinates: next.map(toLngLat) }]));
  };
  const streets = [...new Set((match.data?.points ?? []).flatMap((point) => point.streetName ?? []))];

  return (
    <Page title={tr('GPS trace', 'Trace GPS')} back={back}>
      <p className="hint">{tr('A GPS is a few meters off. The service puts the journey back on the real roads.', 'Un GPS se trompe de quelques mètres. Le service replace le parcours sur les vraies routes.')}</p>
      <ModePicker value={mode} onChange={(next) => travelMode.set({ mode: next })} />
      <div className="row">
        <FileButton label={tr('Open a GPX or a CSV', 'Ouvrir un GPX ou un CSV')} accept=".gpx,.csv,.txt" onText={(text, name) => load(name.toLowerCase().endsWith('.gpx') ? pointsOfGpx(text) : pointsOf(parseTable(text)).map((item) => item.location))} />
        <PrefillButton onClick={() => void sample().then(load, (error: unknown) => toast(errorText(error)))} />
        {points.length > 0 && <Button look="plain" onClick={() => setPoints([])}>{tr('Clear', 'Effacer')}</Button>}
      </div>
      <p className="hint">{tr('You can also tap the map to put the points one by one.', 'Vous pouvez aussi toucher la carte pour poser les points un par un.')}</p>
      {points.length > MAX_POINTS && <Notice>{tr('This journey has', 'Ce parcours a')} {number(points.length)} {tr('points:', 'points :')} {MAX_POINTS} {tr('are used, spread from start to end.', 'sont utilisés, répartis du début à la fin.')}</Notice>}
      {match.error && <Failure text={match.error} retry={match.reload} />}
      {match.loading && <Loading text={tr('Matching with the roads', 'Recalage sur les routes')} />}
      {match.data && !match.loading && (
        <Section title={tr('Corrected journey', 'Parcours corrigé')}>
          <FallbackNotice fallback={match.data.fallback} />
          <dl className="facts">
            <dt>Distance</dt><dd>{distance(match.data.distanceMeters)}</dd>
            <dt>{tr('Matched points', 'Points placés')}</dt><dd>{match.data.matched ?? match.data.points.length} {tr('of', 'sur')} {match.data.submitted ?? path.length}</dd>
            {match.data.confidence !== null && (<><dt>{tr('Confidence', 'Confiance')}</dt><dd>{percent(Math.round(match.data.confidence * 100))}</dd></>)}
            {match.data.segments.length > 1 && (<><dt>{tr('Pieces', 'Morceaux')}</dt><dd>{plural(match.data.segments.length, tr('piece', 'morceau'), tr('pieces', 'morceaux'))}{tr(', the signal was cut', ', le signal a été coupé')}</dd></>)}
            {streets.length > 0 && (<><dt>{tr('Streets', 'Rues')}</dt><dd>{streets.join(', ')}</dd></>)}
          </dl>
          <p className="hint">{tr('Dashed line: the original journey. Solid line: the corrected one.', 'En pointillé, le parcours d\'origine. En trait plein, le parcours corrigé.')}</p>
        </Section>
      )}
    </Page>
  );
}

/** A real route in Bamako, blurred by up to 12 metres like a phone would. */
async function sample(): Promise<LatLng[]> {
  const { data } = await oam().directions({ from: [12.6392, -8.0028], to: [12.65, -7.98], mode: 'motorcycle' });
  const line = data.routes[0].geometry.coordinates;
  const length = lineLength(line);
  return Array.from({ length: 40 }, (_, i) => {
    const { point } = along(line, (i / 39) * length);
    return shift(point, Math.sin(i * 12.9) * 12, Math.cos(i * 78.2) * 12);
  });
}
