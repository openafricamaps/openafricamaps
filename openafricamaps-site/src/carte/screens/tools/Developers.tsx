import { useEffect, useRef, useState } from 'react';
import { createAddressAutocomplete, GoogleMapsAdapter, MapboxAdapter, renderPlacesList } from '@openafricamaps/sdk';
import { FetchSource, PMTiles } from 'pmtiles';
import { CopyValue } from '../../components/PointCard';
import { Button, Failure, Loading, Page, Section, Tabs, toast } from '../../components/ui';
import { number } from '../../lib/format';
import { oam, SERVICE_URL, settings } from '../../lib/oam';
import { useAsync } from '../../lib/useAsync';
import { mapCenter, showPoint } from '../../map/map';
import { LANG, tr } from '../../lib/i18n';
import { inLang } from '@/langue';

type Kit = 'google' | 'mapbox';
const FROM = { latitude: 12.6392, longitude: -8.0028 };
const TO = { latitude: 12.65, longitude: -7.99 };

/** The same calls an application written for Google Maps or Mapbox would make. */
const EXAMPLES: Record<Kit, Array<{ name: string; run: () => Promise<unknown> }>> = {
  google: [
    { name: 'geocode', run: () => new GoogleMapsAdapter(oam()).geocode({ address: 'Hamdallaye, Bamako', region: 'ML', language: LANG }) },
    { name: 'reverseGeocode', run: () => new GoogleMapsAdapter(oam()).reverseGeocode({ latlng: { lat: FROM.latitude, lng: FROM.longitude } }) },
    { name: 'directions', run: () => new GoogleMapsAdapter(oam()).directions({ origin: FROM, destination: TO, mode: 'motorcycle', language: LANG }) },
    { name: 'distanceMatrix', run: () => new GoogleMapsAdapter(oam()).distanceMatrix({ origins: [FROM], destinations: [TO] }) },
    { name: 'placeAutocomplete', run: () => new GoogleMapsAdapter(oam()).placeAutocomplete({ input: 'badala', location: { lat: FROM.latitude, lng: FROM.longitude } }) },
    { name: 'nearbySearch', run: () => new GoogleMapsAdapter(oam()).nearbySearch({ location: { lat: FROM.latitude, lng: FROM.longitude }, radius: 1000, type: 'pharmacie' }) },
    { name: 'validateAddress', run: () => new GoogleMapsAdapter(oam()).validateAddress({ address: { regionCode: 'ML', addressLines: ['Rue 14', 'Badalabugu', 'Bamako'] } }) },
    { name: 'timezone', run: () => new GoogleMapsAdapter(oam()).timezone({ location: { lat: FROM.latitude, lng: FROM.longitude } }) },
    { name: 'staticMapUrl', run: async () => new GoogleMapsAdapter(oam()).staticMapUrl({ center: { lat: FROM.latitude, lng: FROM.longitude }, zoom: 14, size: '600x400' }) },
  ],
  mapbox: [
    { name: 'forwardGeocode', run: () => new MapboxAdapter(oam()).forwardGeocode({ query: 'Hamdallaye', country: 'ML', language: LANG, limit: 3 }) },
    { name: 'reverseGeocode', run: () => new MapboxAdapter(oam()).reverseGeocode([FROM.longitude, FROM.latitude], { language: LANG }) },
    { name: 'getDirections', run: () => new MapboxAdapter(oam()).getDirections({ waypoints: [[FROM.longitude, FROM.latitude], [TO.longitude, TO.latitude]], profile: 'driving', language: LANG }) },
    { name: 'getIsochrone', run: () => new MapboxAdapter(oam()).getIsochrone({ coordinates: [FROM.longitude, FROM.latitude], contoursMinutes: [5, 10] }) },
    { name: 'getMatrix', run: () => new MapboxAdapter(oam()).getMatrix({ coordinates: [[FROM.longitude, FROM.latitude], [TO.longitude, TO.latitude]] }) },
    { name: 'getOptimization', run: () => new MapboxAdapter(oam()).getOptimization({ waypoints: [[FROM.longitude, FROM.latitude], [TO.longitude, TO.latitude], [-7.96, 12.655]] }) },
  ],
};

export function Developers({ back }: { back: () => void }) {
  const { apiKey } = settings.use();
  const [kit, setKit] = useState<Kit>('google');
  const [call, setCall] = useState('geocode');
  const example = EXAMPLES[kit].find((item) => item.name === call) ?? EXAMPLES[kit][0];
  const answer = useAsync(example.run, [kit, example.name]);
  const metadata = useAsync(() => oam().mapMetadata().then(({ data }) => data), []);
  // Only the first bytes of the archive are read, never the whole file.
  const archive = useAsync(() => new PMTiles(new FetchSource(oam().pmtilesUrl(), new Headers(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}))).getHeader(), [apiKey]);
  const styles = useAsync(() => oam().mapStyles().then(({ data }) => data), []);

  return (
    <Page title={tr('For developers', 'Pour développeurs')} back={back}>
      <Button onClick={() => window.open(inLang(LANG, '/docs'), '_blank', 'noreferrer')}>{tr('Open the documentation', 'Ouvrir la documentation')}</Button>
      <Button onClick={() => window.open(`${SERVICE_URL}/v1/docs`, '_blank', 'noreferrer')}>{tr('Try each address on the service', 'Essayer chaque adresse sur le service')}</Button>

      <Section title={tr('Coming from Google Maps or Mapbox', 'Venir de Google Maps ou de Mapbox')}>
        <p className="hint">{tr('The SDK answers in the format your application already knows.', 'Le SDK répond dans le format que votre application connaît déjà.')}</p>
        <Tabs<Kit> label="Format" value={kit} onChange={setKit} options={[{ id: 'google', label: 'Google Maps' }, { id: 'mapbox', label: 'Mapbox' }]} />
        <select aria-label={tr('Function', 'Fonction')} value={example.name} onChange={(event) => setCall(event.target.value)}>
          {EXAMPLES[kit].map((item) => <option key={item.name}>{item.name}</option>)}
        </select>
        {answer.error && <Failure text={answer.error} retry={answer.reload} />}
        {answer.loading && <Loading />}
        {answer.data !== null && !answer.loading && <pre tabIndex={0}>{JSON.stringify(answer.data, null, 2).slice(0, 4000)}</pre>}
      </Section>

      <Section title={tr('Ready-made components', 'Composants prêts à poser')}>
        <p className="hint">{tr('An address field and a list of places, without any other library.', 'Un champ d\'adresse et une liste de lieux, sans autre bibliothèque.')}</p>
        <Widgets />
      </Section>

      <Section title={tr('Addresses of the maps', 'Adresses des cartes')}>
        {metadata.error && <Failure text={metadata.error} retry={metadata.reload} />}
        {metadata.data && (
          <dl className="facts">
            <dt>{tr('Tiles', 'Tuiles')}</dt><dd><CopyValue text={metadata.data.basemap.tiles} /></dd>
            <dt>{tr('Boundaries', 'Limites')}</dt><dd><CopyValue text={metadata.data.overlay.tiles} /></dd>
            <dt>{tr('Letters', 'Lettres')}</dt><dd><CopyValue text={metadata.data.glyphs} /></dd>
            <dt>{tr('Icons', 'Icônes')}</dt><dd><CopyValue text={metadata.data.sprites} /></dd>
            <dt>Archive</dt><dd><CopyValue text={oam().pmtilesUrl()} /></dd>
            {archive.data && (<><dt>{tr('Contents', 'Contenu')}</dt><dd>{number(archive.data.numAddressedTiles)} {tr('tiles, from zoom', 'tuiles, du zoom')} {archive.data.minZoom} {tr('to zoom', 'au zoom')} {archive.data.maxZoom}</dd></>)}
            <dt>Version</dt><dd>{metadata.data.basemap.version ?? tr('None', 'Aucune')} ({metadata.data.basemap.provider})</dd>
            {styles.data?.map((style) => (
              <div key={style.id} style={{ display: 'contents' }}><dt>Style {style.id}</dt><dd><CopyValue text={style.url} /></dd></div>
            ))}
          </dl>
        )}
      </Section>
    </Page>
  );
}

function Widgets() {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!input.current) return;
    return createAddressAutocomplete(input.current, oam(), {
      at: mapCenter(),
      limit: 5,
      onSelect: (found) => {
        showPoint(found);
        oam().places({ near: found, radiusMeters: 1000, limit: 5 }).then(
          ({ data }) => list.current && renderPlacesList(list.current, data),
          () => toast(tr('Nearby places are not available.', 'Les lieux proches ne sont pas disponibles.')),
        );
      },
    });
  }, []);
  return (
    <div data-theme="light" style={{ background: '#fff', color: '#241C19', padding: 12, borderRadius: 10, border: '1px solid var(--line)' }}>
      <div><input ref={input} type="text" aria-label={tr('Address field of the SDK', 'Champ d\'adresse du SDK')} placeholder={tr('Address field of the SDK', 'Champ d\'adresse du SDK')} /></div>
      <div ref={list} />
    </div>
  );
}
