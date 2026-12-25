import { useEffect, useMemo, useState } from 'react';
import { Download, Route as RouteIcon, X } from 'lucide-react';
import { FileButton } from '../components/FileButton';
import { PrefillButton } from '../components/PrefillButton';
import { EXAMPLE } from '../lib/examples';
import { SearchField } from '../components/SearchField';
import { Button, Failure, FallbackNotice, IconButton, Loading, ModePicker, Notice, Page, Section, Switch, toast } from '../components/ui';
import { boundsOf, boundsOfPoints, feature } from '../lib/geo';
import { distance, duration, plural } from '../lib/format';
import { errorText, oam } from '../lib/oam';
import { locateTexts } from '../lib/search';
import { go } from '../lib/route';
import { has, service } from '../lib/service';
import { addToTour, MAX_STOPS, MAX_TOUR, newStop, tour, travelMode, trip } from '../lib/state';
import { download, parseTable, pointsOf, toCsv, type NamedPoint } from '../lib/tables';
import { useAsync } from '../lib/useAsync';
import { mapCenter, showBounds, useMapClick, useOverlay, usePins } from '../map/map';

/** 17 × 17 stays under the 300 cells the service accepts at once. */
const MAX_MATRIX = 17;

export function Tour() {
  const points = tour.use();
  const { mode } = travelMode.use();
  const withMatrix = has('matrix', service.use());
  const [roundtrip, setRoundtrip] = useState(true);
  const [keepFirst, setKeepFirst] = useState(true);
  const [keepLast, setKeepLast] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const [showMatrix, setShowMatrix] = useState(false);

  const key = JSON.stringify([points, mode, roundtrip, keepFirst, keepLast]);
  const answer = useAsync(
    asked === key
      ? async () => {
          const { data, meta } = await oam().optimize({
            waypoints: points.map((point) => point.location),
            mode,
            roundtrip,
            source: keepFirst || !roundtrip ? 'first' : 'any',
            destination: !roundtrip && keepLast ? 'last' : 'any',
          });
          return { ...data, fallback: meta.modeFallback };
        }
      : null,
    [asked, key],
  );
  const result = asked === key ? answer.data : null;
  const order = result?.waypointOrder ?? points.map((_, index) => index);
  const ordered = order.map((index) => points[index]).filter(Boolean);

  useEffect(() => {
    if (result) showBounds(boundsOf([result.route.geometry]));
  }, [result]);
  useOverlay('tour', useMemo(() => (result ? [feature(result.route.geometry, { width: 5 })] : []), [result]));
  usePins(ordered.map((point, index) => ({ id: String(index), point: point.location, text: String(index + 1), title: point.name, tone: 'ink' as const })));
  useMapClick((location) => {
    if (!addToTour({ name: `Arrêt ${points.length + 1}`, location })) return toast('La tournée est pleine (50 arrêts).');
    oam().reverse(location).then(
      ({ data }) => tour.set((all) => all.map((point) => (point.location === location ? { ...point, name: data.humanAddress } : point))),
      () => undefined,
    );
  });

  const importFile = async (text: string) => {
    const rows = parseTable(text);
    let found = pointsOf(rows);
    if (found.length === 0) {
      try {
        found = await geocodeRows(rows);
      } catch (error) {
        return toast(errorText(error));
      }
    }
    const room = MAX_TOUR - points.length;
    tour.set([...points, ...found.slice(0, room)]);
    showBounds(boundsOfPoints(found.map((point) => point.location)));
    toast(found.length ? `${plural(Math.min(found.length, room), 'arrêt ajouté', 'arrêts ajoutés')}` : 'Aucune position ni adresse reconnue dans ce fichier.');
  };
  const toTrip = () => {
    const stops = roundtrip ? [...ordered, ordered[0]] : ordered;
    trip.set(stops.map((point) => newStop(point.name, point.location)));
    go('/trajet');
  };
  const remove = (point: NamedPoint) => tour.set(points.filter((item) => item !== point));

  return (
    <Page title="Tournée">
      <p className="hint">Ajoutez vos arrêts dans n'importe quel ordre : le service trouve le plus court.</p>
      <ModePicker value={mode} onChange={(next) => travelMode.set({ mode: next })} />
      <SearchField label="Ajouter un arrêt" placeholder="Ajouter un arrêt" value="" key={points.length} onPick={(found) => addToTour({ name: found.title, location: found.point })} />
      <div className="row">
        <FileButton label="Importer un fichier" accept=".csv,.txt,text/csv" onText={(text) => void importFile(text)} />
        <PrefillButton onClick={() => void importFile(EXAMPLE.tour)} />
        {points.length > 0 && <Button look="plain" onClick={() => tour.set([])}>Tout retirer</Button>}
      </div>
      <div>
        <Switch checked={roundtrip} onChange={setRoundtrip}>Revenir au départ</Switch>
        {roundtrip ? (
          <Switch checked={keepFirst} onChange={setKeepFirst}>Commencer par le premier arrêt</Switch>
        ) : (
          <Switch checked={keepLast} onChange={setKeepLast}>Finir par le dernier arrêt</Switch>
        )}
      </div>
      <Button look="main" disabled={points.length < 3} busy={answer.loading} onClick={() => (asked === key ? answer.reload() : setAsked(key))}>
        Trouver le meilleur ordre
      </Button>
      {points.length < 3 && <p className="hint">Il faut au moins trois arrêts.</p>}
      {answer.error && <Failure text={answer.error} retry={answer.reload} />}
      {result && (
        <>
          <FallbackNotice fallback={result.fallback} />
          <div className="row">
            <span className="big">{duration(result.route.durationSeconds)}</span>
            <span className="hint">{distance(result.route.distanceMeters)}, {plural(points.length, 'arrêt')}</span>
          </div>
          <div className="row">
            <Button disabled={ordered.length + (roundtrip ? 1 : 0) > MAX_STOPS} onClick={toTrip}><RouteIcon size={18} aria-hidden /> Ouvrir en trajet</Button>
            <Button onClick={() => download('tournee.csv', toCsv([['Ordre', 'Nom', 'Latitude', 'Longitude'], ...ordered.map((point, i) => [i + 1, point.name, point.location.latitude, point.location.longitude])]))}>
              <Download size={18} aria-hidden /> CSV
            </Button>
          </div>
          {ordered.length + (roundtrip ? 1 : 0) > MAX_STOPS && <p className="hint">Un trajet guidé accepte 25 arrêts au plus.</p>}
        </>
      )}
      {points.length > 0 && (
        <Section title={result ? 'Ordre conseillé' : plural(points.length, 'arrêt')}>
          <ol className="stack">
            {ordered.map((point, index) => (
              <li key={`${point.name}-${index}`} className="stop">
                <span className="number" aria-hidden>{index + 1}</span>
                <span>{point.name}</span>
                <IconButton label={`Retirer ${point.name}`} onClick={() => remove(point)}><X size={18} /></IconButton>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {points.length >= 2 && withMatrix && (
        <Section title="Distances entre les arrêts" actions={<Button look="plain" onClick={() => setShowMatrix(!showMatrix)}>{showMatrix ? 'Masquer' : 'Afficher'}</Button>}>
          {showMatrix && (points.length > MAX_MATRIX ? <Notice>Le tableau est limité à {MAX_MATRIX} arrêts.</Notice> : <MatrixTable points={points} />)}
        </Section>
      )}
    </Page>
  );
}

function MatrixTable({ points }: { points: NamedPoint[] }) {
  const { mode } = travelMode.use();
  const matrix = useAsync(
    () => oam().matrix({ origins: points.map((point) => point.location), mode }).then((answer) => answer.data),
    [JSON.stringify(points), mode],
  );
  if (matrix.error) return <Failure text={matrix.error} retry={matrix.reload} />;
  if (!matrix.data) return <Loading />;
  const { durations, distances } = matrix.data;
  return (
    <>
      <div className="table" tabIndex={0} role="region" aria-label="Distances entre les arrêts">
        <table>
          <thead><tr><th>De / vers</th>{points.map((point, i) => <th key={i} title={point.name}>{i + 1}</th>)}</tr></thead>
          <tbody>
            {points.map((point, i) => (
              <tr key={i}>
                <th title={point.name}>{i + 1}</th>
                {points.map((_, j) => (
                  <td key={j} className="num">
                    {i === j ? '' : durations[i][j] === null ? 'Aucune route' : <>{duration(durations[i][j]!)}<br /><span className="hint">{distance(distances[i][j] ?? 0)}</span></>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button
        onClick={() => download('distances.csv', toCsv([
          ['De', 'Vers', 'Secondes', 'Mètres'],
          ...points.flatMap((from, i) => points.map((to, j) => [from.name, to.name, durations[i][j], distances[i][j]])),
        ]))}
      >
        <Download size={18} aria-hidden /> CSV
      </Button>
    </>
  );
}

async function geocodeRows(rows: string[][]): Promise<NamedPoint[]> {
  const texts = rows.map((cells) => cells.join(' ')).slice(0, MAX_TOUR);
  if (texts.length === 0) return [];
  const found = await locateTexts(texts, mapCenter());
  return found.flatMap((item, i) => (item ? [{ name: texts[i], location: item.point }] : []));
}
