import { useEffect, useMemo, useState } from 'react';
import type { Area, Country, Locality } from '@openafricamaps/sdk';
import { FoundRow } from '../components/FoundRow';
import { PlacesIn } from '../components/PlacesIn';
import { Badge, Button, Chip, Failure, Loading, Notice, Page, Section, Switch } from '../components/ui';
import { boundsOf, boundsOfPoints, feature, toLngLat } from '../lib/geo';
import { countryName, date } from '../lib/format';
import { kindLabel, KINDS } from '../lib/labels';
import { oam } from '../lib/oam';
import { go, pointPath } from '../lib/route';
import { useAsync, useDebounced } from '../lib/useAsync';
import { showBounds, showPoint, useOverlay } from '../map/map';
import { tr } from '../lib/i18n';

/** Goes down from a country to its regions, then to towns and neighbourhoods. */
export function Territory() {
  const [country, setCountry] = useState<Country | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  const [locality, setLocality] = useState<Locality | null>(null);
  const countries = useAsync(() => oam().countries().then((answer) => answer.data), []);

  const only = countries.data?.length === 1 ? countries.data[0] : null;
  const current = country ?? only;
  if (locality) return <LocalityPage locality={locality} back={() => setLocality(null)} />;
  if (current && area) return <AreaPage key={area.id} country={current} area={area} back={setArea} open={setArea} openLocality={setLocality} />;
  if (current) return <CountryPage country={current} back={only ? undefined : () => setCountry(null)} open={setArea} />;
  return (
    <Page title={tr('Territory', 'Territoire')}>
      {countries.error && <Failure text={countries.error} retry={countries.reload} />}
      {countries.loading && <Loading />}
      {countries.data?.length === 0 && <Notice>{tr('No country installed. Add one on the server, in its administration (/admin).', 'Aucun pays installé. Ajoutez-en un sur le serveur, dans son administration (/admin).')}</Notice>}
      <ul className="list">
        {countries.data?.map((item) => <FoundRow key={item.code} title={countryName(item.code)} subtitle={item.code} onClick={() => setCountry(item)} />)}
      </ul>
    </Page>
  );
}

const LEVELS: Record<number, string> = { 1: tr('Region', 'Région'), 2: 'Cercle', 3: 'Commune', 4: tr('Neighborhood', 'Quartier') };

function CountryPage({ country: { code }, back, open }: { country: Country; back?: () => void; open: (area: Area) => void }) {
  const country = useAsync(() => oam().country(code).then((answer) => answer.data), [code]);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  // With a name, every level is searched: a district is found without knowing its region.
  const areas = useAsync(() => oam().areas(code, { ...(q ? { q } : { level: 1 }), limit: 100 }).then((answer) => answer.data), [code, q]);
  const data = country.data;
  return (
    <Page title={data?.name ?? tr('Territory', 'Territoire')} back={back}>
      {country.error && <Failure text={country.error} retry={country.reload} />}
      {data && (
        <dl className="facts">
          <dt>{tr('Data from', 'Données du')}</dt><dd>{data.osmDataTimestamp ? date(data.osmDataTimestamp) : tr('Unknown date', 'Date inconnue')}</dd>
          <dt>{tr('Time zone', 'Fuseau horaire')}</dt><dd>{data.timezone ?? tr('Unknown', 'Inconnu')}</dd>
        </dl>
      )}
      {data?.map.center && <Button onClick={() => showPoint(data.map.center!, data.map.defaultZoom ?? 5)}>{tr('See on the map', 'Voir sur la carte')}</Button>}
      <Section title={tr('Regions', 'Régions')}>
        <input type="text" aria-label={tr('Region, cercle or commune', 'Région, cercle ou commune')} placeholder={tr('Region, cercle or commune', 'Région, cercle ou commune')} value={text} onChange={(event) => setText(event.target.value)} />
        {areas.error && <Failure text={areas.error} retry={areas.reload} />}
        {areas.loading && <Loading />}
        {areas.data?.length === 0 && !areas.loading && <Notice>{tr('No territory has this name.', 'Aucun territoire ne porte ce nom.')}</Notice>}
        <ul className="list">
          {areas.data?.map((area) => <FoundRow key={area.id} title={area.name} subtitle={area.localType ?? LEVELS[area.level] ?? tr('Territory', 'Territoire')} onClick={() => open(area)} />)}
        </ul>
      </Section>
    </Page>
  );
}

function AreaPage({ country, area, back, open, openLocality }: {
  country: Country; area: Area; back: (area: Area | null) => void; open: (area: Area) => void; openLocality: (locality: Locality) => void;
}) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState<string | null>(null);
  const [borders, setBorders] = useState(false);
  const q = useDebounced(text.trim(), 250);
  const detail = useAsync(() => oam().area(area.id).then((answer) => answer.data), [area.id]);
  const children = useAsync(() => oam().areas(country.code, { parent: area.id, limit: 100 }).then((answer) => answer.data), [area.id]);
  const localities = useAsync(
    () => oam().localities({ country: country.code, area: area.id, q: q || undefined, kind: kind ?? undefined, limit: 100, geometry: borders || undefined }).then((answer) => answer.data),
    [area.id, q, kind, borders],
  );

  useOverlay(
    'localities',
    useMemo(
      () =>
        (localities.data ?? []).flatMap((item) => [
          ...(item.boundary ? [feature(item.boundary, { color: 'ink', opacity: 0.06, width: 1.2, id: item.id })] : []),
          ...(item.location ? [feature({ type: 'Point', coordinates: toLngLat(item.location) }, { id: item.id, label: item.name, radius: 5 })] : []),
        ]),
      [localities.data],
    ),
    (id) => {
      const found = localities.data?.find((item) => item.id === id);
      if (found) openLocality(found);
    },
  );
  useEffect(() => {
    if (localities.data?.length) showBounds(boundsOfPoints(localities.data.flatMap((item) => item.location ?? [])), 14);
  }, [localities.data]);

  const parents = detail.data?.breadcrumb.slice(0, -1) ?? [];
  return (
    <Page title={area.name} back={() => back(parents.at(-1) ?? null)}>
      <p className="hint">{[countryName(country.code), ...parents.map((item) => item.name)].join(' › ')}</p>
      {detail.error && <Failure text={detail.error} retry={detail.reload} />}
      {!!children.data?.length && (
        <Section title="Subdivisions">
          <div className="chips">
            {children.data.map((item) => <Chip key={item.id} on={false} onClick={() => open(item)}>{item.name}</Chip>)}
          </div>
        </Section>
      )}
      <Section title={tr('Cities and neighborhoods', 'Villes et quartiers')}>
        <input type="text" aria-label={tr('Filter by name', 'Filtrer par nom')} placeholder={tr('Filter by name', 'Filtrer par nom')} value={text} onChange={(event) => setText(event.target.value)} />
        <div className="chips">
          {Object.entries(KINDS).map(([id, label]) => <Chip key={id} on={kind === id} onClick={() => setKind(kind === id ? null : id)}>{label}</Chip>)}
        </div>
        <Switch checked={borders} onChange={setBorders}>{tr('Draw the boundaries', 'Dessiner les limites')}</Switch>
        {borders && <p className="hint">{tr('Boundaries marked “estimated” are not official. Localities without a boundary are hidden.', 'Les limites marquées « estimées » ne sont pas officielles. Les localités sans limite sont masquées.')}</p>}
        {localities.error && <Failure text={localities.error} retry={localities.reload} />}
        {localities.loading && <Loading />}
        {localities.data?.length === 0 && !localities.loading && <Notice>{tr('No matching locality.', 'Aucune localité ne correspond.')}</Notice>}
        <ul className="list">
          {localities.data?.map((item) => (
            <FoundRow key={item.id} title={item.name} subtitle={kindLabel(item.kind)} onClick={() => openLocality(item)} aside={item.boundaryIsApproximate && <Badge>{tr('Estimated', 'Estimée')}</Badge>} />
          ))}
        </ul>
        {localities.data?.length === 100 && <p className="hint">{tr('Only the first 100 are shown. Filter by name to find the others.', 'Seules les 100 premières sont affichées. Filtrez par nom pour trouver les autres.')}</p>}
      </Section>
      <PlacesIn within={{ area: area.id }} />
    </Page>
  );
}

function LocalityPage({ locality, back }: { locality: Locality; back: () => void }) {
  useOverlay(
    'locality',
    useMemo(() => {
      if (locality.boundary) return [feature(locality.boundary)];
      return locality.location ? [feature({ type: 'Point', coordinates: toLngLat(locality.location) }, { label: locality.name })] : [];
    }, [locality]),
  );
  useEffect(() => {
    if (locality.boundary) showBounds(boundsOf([locality.boundary]));
    else if (locality.location) showPoint(locality.location, 14);
  }, [locality]);
  return (
    <Page title={locality.name} back={back}>
      <p className="hint">{kindLabel(locality.kind)}{locality.boundaryIsApproximate && tr(', estimated boundary', ', limite estimée')}</p>
      {locality.location && (
        <Button onClick={() => go(pointPath(locality.location!.latitude, locality.location!.longitude))}>{tr('Address and route', 'Adresse et trajet')}</Button>
      )}
      <PlacesIn within={{ locality: locality.id }} />
    </Page>
  );
}
