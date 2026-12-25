import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { FileButton } from '../../components/FileButton';
import { PrefillButton } from '../../components/PrefillButton';
import { EXAMPLE } from '../../lib/examples';
import { Button, Failure, Field, Notice, Page, Section, Tabs } from '../../components/ui';
import { boundsOfPoints, feature, toLngLat, type LatLng } from '../../lib/geo';
import { plural } from '../../lib/format';
import { errorText, oam } from '../../lib/oam';
import { locateTexts } from '../../lib/search';
import { download, parseTable, pointsOf, toCsv } from '../../lib/tables';
import { mapCenter, showBounds, showPoint, useOverlay } from '../../map/map';

type Way = 'forward' | 'reverse';
interface Row { asked: string; answer: string; point: LatLng | null; error?: string }

/** Items the service accepts in one request. */
const PER_REQUEST = 100;
const MAX_ROWS = 500;

export function Batch({ back }: { back: () => void }) {
  const [way, setWay] = useState<Way>('forward');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useOverlay(
    'batch',
    useMemo(
      () => rows.flatMap((row, i) => (row.point ? [feature({ type: 'Point', coordinates: toLngLat(row.point) }, { id: String(i), label: row.asked })] : [])),
      [rows],
    ),
    (id) => rows[Number(id)]?.point && showPoint(rows[Number(id)].point!),
  );

  const table = parseTable(text);
  const points = way === 'reverse' ? pointsOf(table) : [];
  const total = way === 'reverse' ? points.length : table.length;

  const run = async () => {
    setError(null);
    setRows([]);
    const done: Row[] = [];
    try {
      for (let from = 0; from < total; from += PER_REQUEST) {
        setProgress(from / total);
        done.push(...(way === 'forward' ? await forward(table.slice(from, from + PER_REQUEST)) : await reverse(points.slice(from, from + PER_REQUEST).map((item) => item.location))));
        setRows([...done]);
      }
      showBounds(boundsOfPoints(done.flatMap((row) => row.point ?? [])));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setProgress(null);
    }
  };
  const missing = rows.filter((row) => row.error).length;

  return (
    <Page title="Adresses en lot" back={back}>
      <Tabs<Way>
        label="Sens" value={way} onChange={(next) => { setWay(next); setText(''); setRows([]); }}
        options={[{ id: 'forward', label: 'Adresse → position' }, { id: 'reverse', label: 'Position → adresse' }]}
      />
      <Field label={way === 'forward' ? 'Une adresse ou un lieu par ligne' : 'Une position par ligne : latitude, longitude'}>
        <textarea
          value={text} onChange={(event) => setText(event.target.value)} spellCheck={false}
          placeholder={way === 'forward' ? 'Marché de Médine\nHamdallaye ACI 2000\nKoulikoro' : '12.6392, -8.0028\n12.6500, -7.9900'}
        />
      </Field>
      <div className="row">
        <FileButton label="Ouvrir un CSV" accept=".csv,.txt,text/csv" onText={setText} />
        <PrefillButton onClick={() => setText(way === 'forward' ? EXAMPLE.addresses : EXAMPLE.positions)} />
        <Button look="main" busy={progress !== null} disabled={total === 0 || total > MAX_ROWS} onClick={() => void run()}>
          Chercher {total > 0 && plural(total, 'ligne')}
        </Button>
      </div>
      {total > MAX_ROWS && <Notice tone="warn">La liste est limitée à {MAX_ROWS} lignes. Coupez le fichier en plusieurs parties.</Notice>}
      {progress !== null && <div className="progress" role="progressbar" aria-label="Avancement" aria-valuenow={Math.round(progress * 100)}><i style={{ width: `${progress * 100}%` }} /></div>}
      {error && <Failure text={error} />}
      {rows.length > 0 && (
        <Section
          title={missing ? `${rows.length - missing} sur ${rows.length} trouvées` : `${plural(rows.length, 'ligne trouvée', 'lignes trouvées')}`}
          actions={<Button onClick={() => download('adresses.csv', toCsv([['Demande', 'Résultat', 'Latitude', 'Longitude'], ...rows.map((row) => [row.asked, row.answer || row.error, row.point?.latitude, row.point?.longitude])]))}><Download size={18} aria-hidden /> CSV</Button>}
        >
          <div className="table" tabIndex={0} role="region" aria-label="Résultats">
            <table>
              <thead><tr><th>Demande</th><th>Résultat</th></tr></thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    <td>{row.asked}</td>
                    <td>{row.point ? <button type="button" className="link" style={{ margin: 0, textAlign: 'left' }} onClick={() => showPoint(row.point!)}>{row.answer}</button> : <span className="hint">{row.error}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </Page>
  );
}

async function forward(table: string[][]): Promise<Row[]> {
  const asked = table.map((cells) => cells.filter(Boolean).join(', '));
  const found = await locateTexts(asked, mapCenter());
  return found.map((item, i) =>
    item
      ? { asked: asked[i], answer: [item.title, item.subtitle].filter(Boolean).join(', '), point: item.point }
      : { asked: asked[i], answer: '', point: null, error: 'Introuvable' },
  );
}

async function reverse(points: LatLng[]): Promise<Row[]> {
  const { data } = await oam().reverseBatch(points, { detail: 'address' });
  return data.map((item) => {
    const point = points[item.index];
    const asked = `${point.latitude}, ${point.longitude}`;
    return item.ok
      ? { asked, answer: item.result.humanAddress, point }
      : { asked, answer: '', point: null, error: 'Hors des pays installés' };
  });
}
