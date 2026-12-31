import { ExternalLink, Maximize, RotateCcw, Search, X } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Button } from '@/components/keyframery/button';
import { Input, InputGroup } from '@/components/keyframery/input';
import { SegmentedControl, SegmentedControlItem } from '@/components/keyframery/segmented-control';
import { Skeleton } from '@/components/keyframery/skeleton';
import type { Picked } from '@/components/MapCanvas';
import { Choice, Failure, Go, Labeled, Notice, Page, Panel } from '@/components/ui';
import { api, dataTiles, type Bounds, type DataFilter, type DataLayer, type DataSummary, type InstalledCountry, type MissingField } from '@/lib/api';
import { countryName, date, number } from '@/lib/format';
import { LANG, tr } from '@/lib/i18n';
import { categoryLabel, LOCALITY_KINDS, MISSING, PROVIDERS, SOURCES } from '@/lib/labels';
import { osmLink, styleWithData } from '@/lib/map-style';
import { useDark } from '@/lib/theme';
import { useAsync, useDebounced } from '@/lib/use-async';
import { cn } from '@/lib/utils';

/** The map engine is heavy: it is only loaded on this page. */
const MapCanvas = lazy(() => import('@/components/MapCanvas'));

const TYPING_PAUSE_MS = 300;
const LAYERS: Record<DataLayer, string> = {
  places: tr('Places', 'Lieux'),
  localities: tr('Towns', 'Localités'),
  areas: tr('Areas', 'Zones'),
};
const ONE: Record<DataLayer, string> = {
  places: tr('Place', 'Lieu'),
  localities: tr('Town', 'Localité'),
  areas: tr('Area', 'Zone'),
};
const levelLabel = (level: number, name: string | null) => name ?? tr(`Level ${level}`, `Niveau ${level}`);

/** What the service really holds, to check it after an import. */
export function DataMap() {
  const [layer, setLayer] = useState<DataLayer>('places');
  const [filter, setFilter] = useState<DataFilter>({});
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [view, setView] = useState<Bounds | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const q = useDebounced(text.trim(), TYPING_PAUSE_MS);
  const dark = useDark();
  const theme = dark ? 'dark' : 'light';
  const countries = useAsync(() => api.countries(), []);
  const base = useAsync(() => api.baseStyle(theme).then((style) => ({ style, theme })), [theme]);
  const wanted = useMemo(() => ({ ...filter, q }), [filter, q]);
  const summary = useAsync(() => api.dataSummary(wanted).then((counts) => ({ counts, wanted })), [wanted]);

  const change = (next: DataFilter) => {
    setPicked(null);
    setFilter((current) => ({ ...current, ...next }));
  };
  const reset = () => {
    setPicked(null);
    setFilter({});
    setText('');
  };
  const { country } = wanted;
  const style = useMemo(
    () => base.data && styleWithData(base.data.style, dataTiles(layer, wanted), dataTiles('outside', { country }), base.data.theme === 'dark', location.origin),
    [base.data, layer, wanted, country],
  );

  const counts = summary.data?.counts;
  // Goes to the data when the country or the name changes, not at each filter.
  const place = `${wanted.country ?? ''}|${wanted.q}`;
  if (counts && summary.data?.wanted === wanted && seen !== place) {
    setSeen(place);
    if (counts[layer].bounds) setView(counts[layer].bounds);
  }

  const installed = countries.data ?? [];
  const error = summary.error ?? base.error ?? countries.error;
  const noBase = base.data && !Object.keys(base.data.style.sources).length;
  const { 'oam:provider': used, 'oam:chosen': chosen } = (base.data?.style.metadata ?? {}) as Record<string, string | undefined>;
  const filtered = Boolean(text || Object.values(filter).some(Boolean));

  return (
    <Page
      wide
      title={tr('Map', 'Carte')}
      text={tr('What the service holds right now, to check it after an import. Hidden and unfinished countries are shown too.', "Ce que le service contient en ce moment, pour le vérifier après un import. Les pays masqués ou pas encore finis y sont aussi.")}
      actions={
        <>
          {filtered && (
            <Button onClick={reset}>
              <RotateCcw /> {tr('Clear the filters', 'Effacer les filtres')}
            </Button>
          )}
          <Button disabled={!counts?.[layer].bounds} onClick={() => setView([...counts![layer].bounds!])}>
            <Maximize /> {tr('See everything', 'Tout voir')}
          </Button>
        </>
      }
    >
      {error && <Failure text={error} retry={() => { summary.reload(); base.reload(); countries.reload(); }} />}
      {noBase && (
        <Notice tone="warn" title={tr('No base map yet', 'Pas encore de fond de carte')}>
          {tr('The data is shown on an empty background. The map is built after the first import, or from ', "Les données s'affichent sur un fond vide. La carte est fabriquée après le premier import, ou depuis ")}
          <Go to="jobs">{tr('Jobs', 'Travaux')}</Go>.
        </Notice>
      )}
      {used && used !== chosen && (
        <Notice tone="warn" title={tr(`Base map: still ${PROVIDERS[used] ?? used}`, `Fond de carte : encore ${PROVIDERS[used] ?? used}`)}>
          {tr('The one chosen in the settings is not built yet. Follow or start its build in ', "Celui choisi dans les réglages n'est pas encore fabriqué. Suivez ou lancez sa fabrication dans ")}
          <Go to="jobs">{tr('Jobs', 'Travaux')}</Go>.
        </Notice>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Panel>
          <div className="grid gap-4">
            <SegmentedControl aria-label={tr('What to show', 'Quoi afficher')} value={layer} onValueChange={(next) => { if (next) { setLayer(next as DataLayer); setPicked(null); } }}>
              {Object.entries(LAYERS).map(([id, label]) => (
                <SegmentedControlItem key={id} value={id}>{label}</SegmentedControlItem>
              ))}
            </SegmentedControl>
            <InputGroup>
              <Search />
              <Input type="search" aria-label={tr('Search by name', 'Chercher par nom')} placeholder={tr('Search by name', 'Chercher par nom')} maxLength={100} value={text} onChange={(event) => { setPicked(null); setText(event.target.value); }} />
            </InputGroup>
            {installed.length > 0 && (
              <Labeled label={tr('Country', 'Pays')} hint={updatedOn(installed, filter.country)}>
                {(control) => (
                  <Choice {...control} wrapperClassName="w-full" value={filter.country ?? ''} onChange={(country) => change({ country })} options={{ '': tr('All countries', 'Tous les pays'), ...Object.fromEntries(installed.map(({ code }) => [code, countryName(code)])) }} />
                )}
              </Labeled>
            )}
            {counts ? <Filters layer={layer} filter={filter} counts={counts} change={change} /> : <Skeleton className="h-40 rounded-[10px]" />}
          </div>
        </Panel>
        <div className="relative h-[60dvh] min-h-[380px] overflow-hidden max-lg:order-first lg:h-[calc(100dvh-210px)] rounded-[16px] bg-muted shadow-[0_0_0_1px_var(--border)]">
          {style && (
            <Suspense fallback={<Skeleton className="size-full" />}>
              <MapCanvas style={style} bounds={view} onPick={setPicked} />
            </Suspense>
          )}
          {counts && (
            <p role="status" className="pointer-events-none absolute top-3 left-3 rounded-full bg-card px-3 py-1.5 text-[13px] font-medium shadow-[0_0_0_1px_var(--border)]">
              {counts[layer].count ? `${number(counts[layer].count)} ${(counts[layer].count === 1 ? ONE[layer] : LAYERS[layer]).toLowerCase()}` : tr('Nothing matches', 'Rien ne correspond')}
            </p>
          )}
          {picked && <Details picked={picked} layer={layer} onClose={() => setPicked(null)} />}
        </div>
      </div>
    </Page>
  );
}

function updatedOn(installed: InstalledCountry[], code: string | undefined): string {
  const dates = installed.filter((item) => !code || item.code === code).flatMap((item) => item.lastImportedAt ?? []);
  if (!dates.length) return tr('Not imported yet', 'Pas encore importé');
  return `${tr('Last import:', 'Dernier import :')} ${date(dates.sort().at(-1)!)}`;
}

function Filters({ layer, filter, counts, change }: { layer: DataLayer; filter: DataFilter; counts: DataSummary; change: (next: DataFilter) => void }) {
  if (layer === 'localities') {
    return (
      <Counts
        label={tr('Kind', 'Type')} value={filter.kind} onChange={(kind) => change({ kind })}
        rows={counts.localities.kinds.map(({ kind, count }) => ({ id: kind, label: LOCALITY_KINDS[kind] ?? kind, count }))}
      />
    );
  }
  if (layer === 'areas') {
    return (
      <Counts
        label={tr('Level', 'Niveau')} value={filter.level} onChange={(level) => change({ level })}
        rows={counts.areas.levels.map(({ level, name, count }) => ({ id: String(level), label: levelLabel(level, name), count }))}
      />
    );
  }
  const { categories, sources, missing } = counts.places;
  return (
    <>
      <Counts
        label={tr('Category', 'Catégorie')} value={filter.category} onChange={(category) => change({ category })}
        rows={categories.flatMap(({ slug, name, count }) => (slug ? { id: slug, label: categoryLabel(slug, name ?? undefined), count } : []))}
      />
      <Counts
        label={tr('Missing information', 'Informations manquantes')} value={filter.missing} onChange={(field) => change({ missing: field as MissingField | '' })}
        rows={Object.entries(missing).map(([field, count]) => ({ id: field, label: MISSING[field], count }))}
      />
      <Counts
        label={tr('Source', 'Source')} value={filter.source} onChange={(source) => change({ source })}
        rows={sources.map(({ source, count }) => ({ id: source, label: SOURCES[source] ?? source, count }))}
      />
      <p className="text-[13px] text-muted-foreground">
        {tr(`Streets with a name: ${number(counts.streets)}`, `Rues qui ont un nom : ${number(counts.streets)}`)}
      </p>
    </>
  );
}

/** A filter that shows how much each choice holds; a second click removes it. */
function Counts({ label, value, rows, onChange }: { label: string; value?: string; rows: Array<{ id: string; label: string; count: number }>; onChange: (id: string) => void }) {
  if (!rows.length) return null;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[13px] leading-5 font-medium">{label}</legend>
      <ul className="-mx-2 max-h-[264px] [scrollbar-width:thin] overflow-y-auto">
        {rows.map((row) => {
          const chosen = row.id === value;
          return (
            <li key={row.id}>
              <button
                type="button"
                aria-pressed={chosen}
                onClick={() => onChange(chosen ? '' : row.id)}
                className={cn(
                  'flex min-h-8 w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2 py-1 text-left text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  chosen ? 'bg-accent font-medium' : 'hover:bg-foreground/[0.04]',
                )}
              >
                <span className="min-w-0 truncate">{row.label}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{number(row.count)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function Details({ picked, layer, onClose }: { picked: Picked; layer: DataLayer; onClose: () => void }) {
  const { properties: found, latitude, longitude } = picked;
  const textOf = (key: string) => (found[key] === undefined ? undefined : String(found[key]));
  const own = found.source === 'CUSTOM';
  const link = osmLink(textOf(layer === 'places' ? 'id' : 'sourceRef') ?? '');
  const absent = tr('Missing', 'Manquant');
  const rows: Array<[string, string | undefined]> =
    layer === 'places'
      ? [
          [tr('Category', 'Catégorie'), textOf('category') && categoryLabel(textOf('category')!)],
          [tr('Address', 'Adresse'), textOf('address')],
          [tr('Phone', 'Téléphone'), textOf('phone')],
          [tr('Opening hours', 'Horaires'), textOf('openingHours')],
          [tr('Source', 'Source'), SOURCES[textOf('source') ?? ''] ?? textOf('source')],
        ]
      : [
          layer === 'localities'
            ? [tr('Kind', 'Type'), LOCALITY_KINDS[textOf('kind') ?? ''] ?? textOf('kind')]
            : [tr('Level', 'Niveau'), levelLabel(Number(found.level), textOf('localType') ?? null)],
          [tr('Population', 'Habitants'), found.population === undefined ? undefined : number(Number(found.population))],
          ...(layer === 'areas' ? [[tr('Source', 'Source'), textOf('source')] as [string, string | undefined]] : []),
        ];
  if (layer !== 'areas') rows.push([tr('Position', 'Position'), `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`]);
  return (
    <section aria-label={textOf('name')} className="absolute right-3 bottom-10 left-3 max-h-[70%] overflow-y-auto rounded-[14px] bg-card p-4 shadow-[0_0_0_1px_var(--border),0_8px_24px_-8px_rgb(0_0_0/0.25)] sm:right-auto sm:w-[320px]">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 text-[15px] leading-5 font-semibold break-words">{textOf('name')}</h2>
        <Button variant="ghost" size="icon" className="-mt-1.5 -mr-1.5" aria-label={tr('Close', 'Fermer')} onClick={onClose}>
          <X />
        </Button>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px] leading-5">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className={cn('break-words', !value && 'text-muted-foreground italic')}>{value ?? absent}</dd>
          </div>
        ))}
      </dl>
      {(own || link) && (
        <p className="mt-3 border-t border-border pt-3 text-[13px]">
          {own ? (
            <Go to="places">{tr('Edit it in My places', 'Le modifier dans Mes lieux')}</Go>
          ) : (
            <a href={link!} target="_blank" rel="noreferrer" lang={LANG} className="inline-flex items-center gap-1.5 rounded-[4px] font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring dark:text-ring">
              {tr('See or correct it on OpenStreetMap', 'Le voir ou le corriger sur OpenStreetMap')} <ExternalLink className="size-3.5" />
            </a>
          )}
        </p>
      )}
    </section>
  );
}
