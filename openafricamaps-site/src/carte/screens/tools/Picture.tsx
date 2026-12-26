import { useState } from 'react';
import { Copy, Download } from 'lucide-react';
import type { StaticMapFormat } from '@openafricamaps/sdk';
import { copy } from '../../components/PointCard';
import { Button, Failure, Field, Loading, Page, Section, Switch, Tabs } from '../../components/ui';
import { fromLngLat, type LatLng } from '../../lib/geo';
import { bytes } from '../../lib/format';
import { errorText, oam } from '../../lib/oam';
import { trip } from '../../lib/state';
import { download, thin } from '../../lib/tables';
import { useAsync } from '../../lib/useAsync';
import { mapCenter, theMap } from '../../map/map';
import { tr } from '../../lib/i18n';

const SIZES = { '600x400': tr('Landscape', 'Paysage'), '400x600': 'Portrait', '600x600': tr('Square', 'Carré'), '1200x630': tr('Sharing', 'Partage') };
const MAX_PATH = 60;

export function Picture({ back }: { back: () => void }) {
  const [view, setView] = useState(readView);
  const [size, setSize] = useState<keyof typeof SIZES>('600x400');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [format, setFormat] = useState<StaticMapFormat>('png');
  const [sharp, setSharp] = useState(true);
  const [quality, setQuality] = useState(85);
  const [label, setLabel] = useState('');
  const [marker, setMarker] = useState(true);
  const [withTrip, setWithTrip] = useState(false);
  const stops = trip.use().flatMap((stop) => (stop.point ? [stop.point] : []));
  const canDrawTrip = stops.length >= 2;

  const path = useAsync(
    withTrip && canDrawTrip
      ? () => oam().directions({ from: stops[0], to: stops[stops.length - 1], via: stops.slice(1, -1) }).then(({ data }) => thin(data.routes[0].geometry.coordinates, MAX_PATH).map(fromLngLat))
      : null,
    [withTrip, JSON.stringify(stops)],
  );
  const markers = [
    ...(marker ? [pin(view.center, label)] : []),
    ...(withTrip ? stops.map((stop, i) => pin(stop, String(i + 1))) : []),
  ];
  const url = oam().staticMapUrl({
    center: view.center, zoom: view.zoom, size, theme, format, scale: sharp ? 2 : 1,
    ...(format === 'webp' ? { quality } : {}), markers, path: path.data ?? undefined,
  });
  const image = useAsync(
    async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(tr('The image could not be created. Try again in a minute.', 'L\'image n\'a pas pu être créée. Réessayez dans une minute.'));
      const blob = await response.blob();
      return { blob, src: URL.createObjectURL(blob) };
    },
    [url],
  );

  return (
    <Page title={tr('Map image', 'Image de carte')} back={back}>
      <p className="hint">{tr('Move the map, then take the view again.', 'Déplacez la carte, puis reprenez la vue.')}</p>
      <Button onClick={() => setView(readView())}>{tr('Take the view of the map again', 'Reprendre la vue de la carte')}</Button>
      <Field label="Format">
        <select value={size} onChange={(event) => setSize(event.target.value as keyof typeof SIZES)}>
          {Object.entries(SIZES).map(([id, name]) => <option key={id} value={id}>{name} ({id.replace('x', ' × ')})</option>)}
        </select>
      </Field>
      <Tabs label={tr('Theme', 'Thème')} value={theme} onChange={setTheme} options={[{ id: 'light', label: tr('Light', 'Clair') }, { id: 'dark', label: tr('Dark', 'Sombre') }]} />
      <Tabs<StaticMapFormat> label={tr('Type of file', 'Type de fichier')} value={format} onChange={setFormat} options={[{ id: 'png', label: 'PNG' }, { id: 'webp', label: 'WebP' }, { id: 'svg', label: 'SVG' }]} />
      {format === 'webp' && (
        <Field label={tr(`Quality: ${quality}`, `Qualité : ${quality}`)}><input type="range" min={40} max={100} step={5} value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></Field>
      )}
      <div>
        {format !== 'svg' && <Switch checked={sharp} onChange={setSharp}>{tr('High definition', 'Haute définition')}</Switch>}
        <Switch checked={marker} onChange={setMarker}>{tr('Marker at the center', 'Repère au centre')}</Switch>
        {canDrawTrip && <Switch checked={withTrip} onChange={setWithTrip}>{tr('Draw my route', 'Dessiner mon trajet')}</Switch>}
      </div>
      {marker && <Field label={tr('Text of the marker', 'Texte du repère')}><input type="text" maxLength={30} value={label} onChange={(event) => setLabel(event.target.value)} /></Field>}
      <Section title={tr('Preview', 'Aperçu')}>
        {image.error && <Failure text={errorText(new Error(image.error))} retry={image.reload} />}
        {image.loading && <Loading text={tr('Creating the image', 'Création de l\'image')} />}
        {image.data && (
          <>
            <img className="preview" src={image.data.src} alt={tr('Preview of the map image', 'Aperçu de l\'image de carte')} />
            <p className="hint">{bytes(image.data.blob.size)}{tr('. Keep the mention of the sources if you publish this image.', '. Gardez la mention des sources si vous publiez cette image.')}</p>
            <div className="row">
              <Button look="main" onClick={() => download(`${tr('map', 'carte')}.${format}`, image.data!.blob)}><Download size={18} aria-hidden /> {tr('Download', 'Télécharger')}</Button>
              <Button onClick={() => void copy(url, tr('Address copied', 'Adresse copiée'))}><Copy size={18} aria-hidden /> {tr('Address', 'Adresse')}</Button>
            </div>
          </>
        )}
      </Section>
    </Page>
  );
}

const readView = () => ({ center: mapCenter(), zoom: Math.round(theMap()?.getZoom() ?? 13) });
/** The separators of the service cannot appear in a text. */
const pin = (point: LatLng, text: string) =>
  [point.latitude.toFixed(6), point.longitude.toFixed(6), 'C4502A', text.replace(/[|;]/g, ' ')].filter(Boolean).join(',');
