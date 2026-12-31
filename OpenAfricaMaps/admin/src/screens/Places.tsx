import { Download, ExternalLink, FileSpreadsheet, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/keyframery/button';
import { Input, InputGroup } from '@/components/keyframery/input';
import { Textarea } from '@/components/keyframery/textarea';
import { Choice, Confirm, done, Failure, FileButton, Go, Labeled, Loading, Modal, Nothing, Notice, Page, Panel, Row, Rows, SubmitButton, type Question } from '@/components/ui';
import { api, PLACES_PER_REQUEST, type Category, type CustomPlace, type CustomPlaceInput, type InstalledCountry } from '@/lib/api';
import { countryName, plural } from '@/lib/format';
import { errorText } from '@/lib/http';
import { tr } from '@/lib/i18n';
import { categoryLabel } from '@/lib/labels';
import { MARK_COLORS, MARK_ICONS, markOf, tagsOf } from '@/lib/marks';
import { download, parseTable, PLACE_COLUMNS, placesOf, positionOf } from '@/lib/tables';
import { useAsync, useDebounced } from '@/lib/use-async';
import { cn } from '@/lib/utils';

const TYPING_PAUSE_MS = 250;
const labels = (list: Record<string, { label: string }>) => Object.fromEntries(Object.entries(list).map(([id, { label }]) => [id, label]));

/** Shops, depots or relay points of the operator, kept when OpenStreetMap is imported again. */
export function Places() {
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [country, setCountry] = useState('');
  const [editing, setEditing] = useState<CustomPlace | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const q = useDebounced(text.trim(), TYPING_PAUSE_MS);
  const places = useAsync(() => api.places({ q, category, country }), [q, category, country]);
  const categories = useAsync(() => api.categories(), []);
  const countries = useAsync(() => api.countries(), []);

  const known = categories.data ?? [];
  const names = Object.fromEntries(known.map(({ slug, name }) => [slug, categoryLabel(slug, name)]));
  const installed = countries.data ?? [];
  const countryNames = Object.fromEntries(installed.map(({ code }) => [code, countryName(code)]));
  const ready = known.length > 0 && installed.length > 0;
  const groups = [...new Set((places.data ?? []).map((place) => markOf(place.tags).group).filter(Boolean))].sort();
  const filtered = Boolean(q || category || country);

  const askDelete = (place: CustomPlace) =>
    setQuestion({
      title: tr(`Delete “${place.name}”?`, `Supprimer « ${place.name} » ?`),
      text: tr('The place disappears from the map and the search. To put it back, you will have to type it again.', 'Le lieu disparaît de la carte et de la recherche. Pour le remettre, il faudra le saisir de nouveau.'),
      action: tr('Delete', 'Supprimer'),
      danger: true,
      run: async () => {
        await api.deletePlace(place.externalId);
        done(tr('Place deleted', 'Lieu supprimé'));
        places.reload();
      },
    });

  return (
    <Page
      title={tr('My places', 'Mes lieux')}
      text={tr('Your shops, depots or pickup points. Every visitor sees them on the map, and they stay when the data of the country is updated.', 'Vos boutiques, dépôts ou points relais. Tous les visiteurs les voient sur la carte, et ils restent quand les données du pays sont mises à jour.')}
      actions={
        <>
          <Button disabled={!ready} onClick={() => setImporting(true)}>
            <FileSpreadsheet /> {tr('Import a list', 'Importer une liste')}
          </Button>
          <Button variant="primary" disabled={!ready} onClick={() => setEditing('new')}>
            <Plus /> {tr('Add', 'Ajouter')}
          </Button>
        </>
      }
    >
      {(categories.error ?? countries.error) && <Failure text={(categories.error ?? countries.error)!} retry={() => { categories.reload(); countries.reload(); }} />}
      {countries.data?.length === 0 && (
        <Notice tone="warn">
          {tr('A place belongs to a country: add one first.', "Un lieu appartient à un pays : ajoutez-en un d'abord.")} <Go to="countries">{tr('Countries', 'Pays')}</Go>
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <InputGroup className="max-w-sm min-w-52 flex-1">
          <Search />
          <Input type="search" aria-label={tr('Search by name', 'Chercher par nom')} placeholder={tr('Search by name', 'Chercher par nom')} value={text} onChange={(event) => setText(event.target.value)} />
        </InputGroup>
        <Choice aria-label={tr('Category', 'Catégorie')} value={category} onChange={setCategory} options={{ '': tr('All categories', 'Toutes les catégories'), ...names }} />
        {installed.length > 1 && <Choice aria-label={tr('Country', 'Pays')} value={country} onChange={setCountry} options={{ '': tr('All countries', 'Tous les pays'), ...countryNames }} />}
      </div>
      <Panel flush>
        {places.error && <div className="p-5"><Failure text={places.error} retry={places.reload} /></div>}
        {!places.data && places.loading && <Loading lines={4} />}
        {places.data?.length === 0 && (
          <Nothing icon={MapPin} title={filtered ? tr('No place matches', 'Aucun lieu ne correspond') : tr('No place of your own yet', "Aucun lieu à vous pour l'instant")}>
            {!filtered && tr('Add them one by one, or import a list from a spreadsheet.', "Ajoutez-les un par un, ou importez une liste depuis un tableur.")}
          </Nothing>
        )}
        {!!places.data?.length && (
          <div className="-mt-px">
            <Rows>
              {places.data.map((place) => {
                const mark = markOf(place.tags);
                return (
                  <Row
                    key={place.externalId}
                    title={
                      <>
                        <span className={cn('mr-2.5 inline-block size-2.5 rounded-full', MARK_COLORS[mark.color].swatch)} />
                        {place.name}
                      </>
                    }
                    text={[mark.group, names[place.categorySlug ?? ''] ?? categoryLabel(place.categorySlug), place.address, installed.length > 1 && countryName(place.countryCode)].filter(Boolean).join(', ')}
                    onOpen={ready ? () => setEditing(place) : undefined}
                  >
                    <Button variant="ghost" size="icon" aria-label={tr(`Delete ${place.name}`, `Supprimer ${place.name}`)} onClick={() => askDelete(place)}>
                      <Trash2 />
                    </Button>
                  </Row>
                );
              })}
            </Rows>
          </div>
        )}
      </Panel>
      {places.data?.length === PLACES_PER_REQUEST && (
        <Notice>{tr(`Only the first ${PLACES_PER_REQUEST} places are listed. Search by name to find the others.`, `Seuls les ${PLACES_PER_REQUEST} premiers lieux sont affichés. Cherchez par nom pour trouver les autres.`)}</Notice>
      )}
      {editing && (
        <Modal wide title={editing === 'new' ? tr('New place', 'Nouveau lieu') : tr('Edit the place', 'Modifier le lieu')} onClose={() => setEditing(null)}>
          {(close) => <PlaceForm place={editing === 'new' ? null : editing} countries={countryNames} usual={usualCountry(installed, country)} categories={names} groups={groups} close={close} onSaved={places.reload} />}
        </Modal>
      )}
      {importing && (
        <Modal wide title={tr('Import a list of places', 'Importer une liste de lieux')} onClose={() => setImporting(false)}>
          {(close) => <ListForm countries={countryNames} usual={usualCountry(installed, country)} categories={known} names={names} close={close} onSaved={places.reload} />}
        </Modal>
      )}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Page>
  );
}

const usualCountry = (installed: InstalledCountry[], chosen: string) => chosen || (installed.find((item) => item.lastImportedAt) ?? installed[0]).code;

interface FormProps {
  countries: Record<string, string>;
  usual: string;
  close: () => void;
  onSaved: () => void;
}
const CountryField = ({ value, countries, onChange }: { value: string; countries: Record<string, string>; onChange: (code: string) => void }) => (
  <Labeled label={tr('Country', 'Pays')}>{(control) => <Choice {...control} wrapperClassName="w-full" value={value} options={countries} onChange={onChange} />}</Labeled>
);

function PlaceForm({ place, countries, usual, categories, groups, close, onSaved }: FormProps & { place: CustomPlace | null; categories: Record<string, string>; groups: string[] }) {
  const [country, setCountry] = useState(place?.countryCode ?? usual);
  const [form, setForm] = useState({
    name: place?.name ?? '',
    position: place ? `${place.latitude}, ${place.longitude}` : '',
    category: place?.categorySlug ?? '',
    address: place?.address ?? '',
    phone: place?.phone ?? '',
    website: place?.website ?? '',
    openingHours: place?.openingHours ?? '',
  });
  const [mark, setMark] = useState(() => markOf(place?.tags));
  const [error, setError] = useState<string | null>(null);
  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((all) => ({ ...all, [key]: event.target.value })),
  });
  const position = positionOf(form.position);

  const save = async () => {
    if (!position) return setError(tr('The position must look like “latitude, longitude”.', 'La position doit ressembler à « latitude, longitude ».'));
    setError(null);
    const { name, category, address, phone, website, openingHours } = form;
    const item: CustomPlaceInput = {
      externalId: place?.externalId ?? newId(),
      name: name.trim(),
      ...position,
      categorySlug: category,
      address,
      phone,
      website,
      openingHours,
      tags: tagsOf(mark, place?.tags),
    };
    try {
      const { outside } = await api.savePlaces(country, [item]);
      if (outside) throw new Error(tr('This point is outside the chosen country. The place was not saved.', "Ce point est en dehors du pays choisi. Le lieu n'a pas été enregistré."));
      done(tr('Place saved', 'Lieu enregistré'));
      onSaved();
      close();
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  return (
    <form className="grid gap-5">
      <Labeled label={tr('Name', 'Nom')}>{(control) => <Input {...control} required maxLength={200} {...bind('name')} />}</Labeled>
      <Labeled
        label={tr('Position', 'Position')}
        hint={
          position ? (
            <a href={`https://www.openstreetmap.org/?mlat=${position.latitude}&mlon=${position.longitude}#map=17/${position.latitude}/${position.longitude}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline dark:text-ring">
              {tr('Check it on OpenStreetMap', 'Vérifier sur OpenStreetMap')} <ExternalLink className="size-3" />
            </a>
          ) : (
            tr('Latitude, longitude, as copied from a map.', "Latitude, longitude, comme copiées depuis une carte.")
          )
        }
      >
        {(control) => <Input {...control} required spellCheck={false} placeholder={tr('latitude, longitude', 'latitude, longitude')} className="tabular-nums" {...bind('position')} />}
      </Labeled>
      <div className="grid gap-5 sm:grid-cols-2">
        <Labeled label={tr('Category', 'Catégorie')}>
          {(control) => <Choice {...control} required wrapperClassName="w-full" value={form.category} options={{ '': tr('Choose…', 'Choisir…'), ...categories }} onChange={(category) => setForm((all) => ({ ...all, category }))} />}
        </Labeled>
        {!place && Object.keys(countries).length > 1 && <CountryField value={country} countries={countries} onChange={setCountry} />}
      </div>
      <fieldset className="grid gap-5 rounded-[12px] p-4 shadow-[0_0_0_1px_var(--border)]">
        <legend className="sr-only">{tr('On the map', 'Sur la carte')}</legend>
        <div>
          <p className="mb-2 text-[13px] font-medium">{tr('Color on the map', 'Couleur sur la carte')}</p>
          <div className="flex flex-wrap gap-2.5">
            {Object.entries(MARK_COLORS).map(([id, { label, swatch }]) => (
              <label key={id} title={label} className="cursor-pointer">
                <input type="radio" name="color" className="peer sr-only" checked={mark.color === id} onChange={() => setMark((old) => ({ ...old, color: id }))} />
                <span className="sr-only">{label}</span>
                <span className={cn('block size-7 rounded-full ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring', swatch)} />
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Labeled label={tr('Icon', 'Icône')}>
            {(control) => <Choice {...control} wrapperClassName="w-full" value={mark.icon} options={{ '': tr('Icon of the category', 'Icône de la catégorie'), ...labels(MARK_ICONS) }} onChange={(icon) => setMark((old) => ({ ...old, icon }))} />}
          </Labeled>
          <Labeled label={tr('Group', 'Groupe')} hint={tr('Optional, to sort your places on the map.', 'Facultatif, pour trier vos lieux sur la carte.')}>
            {(control) => (
              <>
                <Input {...control} list={`${control.id}-list`} maxLength={60} value={mark.group} onChange={(event) => setMark((old) => ({ ...old, group: event.target.value }))} />
                <datalist id={`${control.id}-list`}>{groups.map((group) => <option key={group} value={group} />)}</datalist>
              </>
            )}
          </Labeled>
        </div>
      </fieldset>
      <Labeled label={tr('Address', 'Adresse')}>{(control) => <Input {...control} maxLength={300} {...bind('address')} />}</Labeled>
      <div className="grid gap-5 sm:grid-cols-2">
        <Labeled label={tr('Phone', 'Téléphone')}>{(control) => <Input {...control} type="tel" maxLength={64} {...bind('phone')} />}</Labeled>
        <Labeled label={tr('Website', 'Site')}>{(control) => <Input {...control} maxLength={300} {...bind('website')} />}</Labeled>
      </div>
      <Labeled label={tr('Opening hours', 'Horaires')} hint={tr('OpenStreetMap format, for example Mo-Sa 08:00-20:00.', 'Format OpenStreetMap, par exemple Mo-Sa 08:00-20:00.')}>
        {(control) => <Input {...control} maxLength={200} {...bind('openingHours')} />}
      </Labeled>
      {error && <Failure text={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={close}>{tr('Cancel', 'Annuler')}</Button>
        <SubmitButton onSend={save}>{tr('Save', 'Enregistrer')}</SubmitButton>
      </div>
    </form>
  );
}

function ListForm({ countries, usual, categories, names, close, onSaved }: FormProps & { categories: Category[]; names: Record<string, string> }) {
  const [country, setCountry] = useState(usual);
  const [category, setCategory] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { places, skipped } = placesOf(parseTable(text), categories);
  const without = places.filter((place) => !place.categorySlug).length;

  const save = async () => {
    setError(null);
    const items = places.map((place) => ({ ...place, categorySlug: place.categorySlug || category }));
    let sent = 0;
    let outside = 0;
    try {
      for (; sent < items.length; sent += PLACES_PER_REQUEST) {
        outside += (await api.savePlaces(country, items.slice(sent, sent + PLACES_PER_REQUEST))).outside;
      }
      done(
        plural(items.length - outside, tr('place saved', 'lieu enregistré'), tr('places saved', 'lieux enregistrés')),
        outside ? tr(`${plural(outside, 'place')} outside the country, not saved.`, `${plural(outside, 'lieu', 'lieux')} en dehors du pays, non enregistrés.`) : undefined,
      );
      onSaved();
      close();
    } catch (failure) {
      setError(sent ? tr(`The first ${sent} lines were sent. Then: ${errorText(failure)}`, `Les ${sent} premières lignes ont été envoyées. Ensuite : ${errorText(failure)}`) : errorText(failure));
      if (sent) onSaved();
    }
  };

  return (
    <form className="grid gap-5">
      <div className="flex flex-wrap gap-2">
        <FileButton label={tr('Open a CSV', 'Ouvrir un CSV')} onText={setText} />
        <Button variant="ghost" onClick={() => download(tr('places.csv', 'lieux.csv'), `${PLACE_COLUMNS}\n`)}>
          <Download /> {tr('Empty template', 'Modèle vide')}
        </Button>
      </div>
      <Labeled label={tr('One place per line', 'Un lieu par ligne')} hint={tr('The first line names the columns. Only the name, the latitude and the longitude are required.', 'La première ligne nomme les colonnes. Seuls le nom, la latitude et la longitude sont obligatoires.')}>
        {(control) => <Textarea {...control} spellCheck={false} className="min-h-36 font-mono" placeholder={PLACE_COLUMNS} value={text} onChange={(event) => setText(event.target.value)} />}
      </Labeled>
      {Object.keys(countries).length > 1 && <CountryField value={country} countries={countries} onChange={setCountry} />}
      {without > 0 && (
        <Labeled label={tr('Category of the lines without one', "Catégorie des lignes qui n'en ont pas")} hint={plural(without, tr('line without a known category', 'ligne sans catégorie connue'), tr('lines without a known category', 'lignes sans catégorie connue'))}>
          {(control) => <Choice {...control} required wrapperClassName="w-full" value={category} options={{ '': tr('Choose…', 'Choisir…'), ...names }} onChange={setCategory} />}
        </Labeled>
      )}
      {skipped > 0 && (
        <Notice tone="warn">
          {plural(skipped, tr('line skipped', 'ligne ignorée'), tr('lines skipped', 'lignes ignorées'))}
          {tr(': the name or the position is missing.', ' : il manque le nom ou la position.')}
        </Notice>
      )}
      {error && <Failure text={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={close}>{tr('Cancel', 'Annuler')}</Button>
        <SubmitButton onSend={save} disabled={places.length === 0}>
          {tr('Save', 'Enregistrer')} {places.length > 0 && plural(places.length, tr('place', 'lieu'), tr('places', 'lieux'))}
        </SubmitButton>
      </div>
    </form>
  );
}

/** `crypto.randomUUID` only exists over https or on this machine. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
