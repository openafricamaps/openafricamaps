import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { FileButton } from '../../components/FileButton';
import { FoundIcon } from '../../components/FoundRow';
import { MarkFields } from '../../components/MarkFields';
import { PrefillButton } from '../../components/PrefillButton';
import { EXAMPLE } from '../../lib/examples';
import { Button, Confirm, Dialog, Failure, Field, IconButton, Loading, Notice, Section, toast } from '../../components/ui';
import { admin, type CustomPlace, type CustomPlaceInput } from '../../lib/admin';
import { feature, toLngLat, type LatLng } from '../../lib/geo';
import { countryName, plural } from '../../lib/format';
import { categoryLabel } from '../../lib/labels';
import { markOf, MARK_ICONS, tagsOf } from '../../lib/marks';
import { errorText, oam } from '../../lib/oam';
import { parseTable } from '../../lib/tables';
import { placesOf } from '../../lib/own-places';
import { loadSharedPlaces } from '../../lib/shared-places';
import { groupsOf } from '../../lib/state';
import { useAsync, useDebounced } from '../../lib/useAsync';
import { markImageId } from '../../map/mark-images';
import { mapCenter, showPoint, useMapClick, useOverlay } from '../../map/map';
import { tr } from '../../lib/i18n';

const PER_REQUEST = 500;
type Draft = Partial<CustomPlace> & LatLng;

/** Shops, depots or relay points of the operator, kept when OpenStreetMap is imported again. */
export function OwnPlaces() {
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<CustomPlace | null>(null);
  const q = useDebounced(text.trim(), 250);
  const places = useAsync(() => admin.places({ q, category }), [q, category]);
  const categories = useAsync(() => oam().categories().then(({ data }) => data), []);
  const countries = useAsync(() => admin.countries(), []);
  const [chosen, setChosen] = useState('');
  const country = chosen || (countries.data?.find((item) => item.lastImportedAt) ?? countries.data?.[0])?.code;
  const [listing, setListing] = useState(false);

  const reload = () => {
    places.reload();
    // The map of the other screens follows; at worst it does so at the next visit.
    loadSharedPlaces().catch(() => undefined);
  };
  const look = (place: CustomPlace) => markOf(place.tags, place.categorySlug);

  useMapClick((point) => setDraft(point));
  useOverlay(
    'own-places',
    useMemo(() => (places.data ?? []).map((place) => feature({ type: 'Point', coordinates: toLngLat(place) }, { id: place.externalId, label: place.name, icon: markImageId(markOf(place.tags, place.categorySlug)) })), [places.data]),
    (id) => setDraft(places.data?.find((place) => place.externalId === id) ?? null),
  );

  const importFile = async (content: string) => {
    const { places: found, skipped } = placesOf(parseTable(content));
    if (!country) return toast(tr('Install a country first.', 'Installez d\'abord un pays.'));
    if (found.length === 0) return toast(tr('No place recognized. The name, latitude and longitude columns are needed.', 'Aucun lieu reconnu. Il faut les colonnes nom, latitude et longitude.'));
    try {
      let outside = 0;
      for (let from = 0; from < found.length; from += PER_REQUEST) {
        outside += (await admin.savePlaces(country, found.slice(from, from + PER_REQUEST))).outside;
      }
      toast(`${plural(found.length - outside, tr('place saved', 'lieu enregistré'), tr('places saved', 'lieux enregistrés'))}${skipped + outside ? `, ${plural(skipped + outside, tr('line skipped', 'ligne ignorée'), tr('lines skipped', 'lignes ignorées'))}` : ''}`);
      reload();
      setListing(false);
    } catch (error) {
      toast(errorText(error));
    }
  };
  const remove = async () => {
    if (!removing) return;
    try {
      await admin.deletePlace(removing.externalId);
      reload();
    } catch (error) {
      toast(errorText(error));
    }
    setRemoving(null);
  };

  return (
    <Section title={tr('My places', 'Mes lieux')} actions={<Button look="main" onClick={() => setDraft(mapCenter())}><Plus size={18} aria-hidden /> {tr('Add', 'Ajouter')}</Button>}>
      <p className="hint">{tr('Your shops, depots or pickup points. Tap the map to put one. Every visitor sees them on the map, and they stay when the data of the country is updated.', 'Vos boutiques, dépôts ou points relais. Touchez la carte pour en placer un. Tous les visiteurs les voient sur la carte, et ils restent quand les données du pays sont mises à jour.')}</p>
      <Button onClick={() => setListing(true)}>{tr('Add a list or a file', 'Ajouter une liste ou un fichier')}</Button>
      {(countries.data?.length ?? 0) > 1 && (
        <Field label={tr('Country of the added places', 'Pays des lieux ajoutés')}>
          <select value={country} onChange={(event) => setChosen(event.target.value)}>
            {countries.data?.map((item) => <option key={item.code} value={item.code}>{countryName(item.code)}</option>)}
          </select>
        </Field>
      )}
      <div className="columns">
        <input type="text" aria-label={tr('Filter by name', 'Filtrer par nom')} placeholder={tr('Filter by name', 'Filtrer par nom')} value={text} onChange={(event) => setText(event.target.value)} />
        <select aria-label={tr('Category', 'Catégorie')} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">{tr('All categories', 'Toutes les catégories')}</option>
          {categories.data?.map((item) => <option key={item.slug} value={item.slug}>{categoryLabel(item.slug, item.name)}</option>)}
        </select>
      </div>
      {places.error && <Failure text={places.error} retry={places.reload} />}
      {!places.data && places.loading && <Loading />}
      {places.data?.length === 0 && <Notice>{tr('None of your own places yet.', 'Aucun lieu à vous pour l\'instant.')}</Notice>}
      <ul className="stack">
        {places.data?.map((place) => (
          <li key={place.externalId} className="row">
            <button type="button" className="found grow" onClick={() => { showPoint(place); setDraft(place); }}>
              <FoundIcon mark={look(place)} />
              <span className="grow"><span className="title">{place.name}</span><span className="subtitle">{[look(place).group, categoryLabel(place.categorySlug)].filter(Boolean).join(' · ')}</span></span>
            </button>
            <IconButton label={tr(`Delete ${place.name}`, `Supprimer ${place.name}`)} onClick={() => setRemoving(place)}><Trash2 size={18} /></IconButton>
          </li>
        ))}
      </ul>
      {draft && country && <PlaceForm key={draft.externalId ?? 'new'} draft={draft} country={country} groups={groupsOf(places.data?.map(look) ?? [])} categories={categories.data?.map((item) => item.slug) ?? []} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); reload(); }} />}
      {listing && <ListForm onClose={() => setListing(false)} onSend={importFile} />}
      {removing && <Confirm title={tr(`Delete “${removing.name}”?`, `Supprimer « ${removing.name} » ?`)} text={tr('The place disappears from the search. To put it back, you will have to type it again.', 'Le lieu disparaît de la recherche. Pour le remettre, il faudra le saisir de nouveau.')} action={tr('Delete', 'Supprimer')} danger onConfirm={() => void remove()} onClose={() => setRemoving(null)} />}
    </Section>
  );
}

function ListForm({ onClose, onSend }: { onClose: () => void; onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { places, skipped } = placesOf(parseTable(text));
  const send = async () => {
    setBusy(true);
    await onSend(text);
    setBusy(false);
  };
  return (
    <Dialog title={tr('Add a list of places', 'Ajouter une liste de lieux')} onClose={onClose}>
      <div className="stack">
        <div className="row">
          <FileButton label={tr('Open a CSV', 'Ouvrir un CSV')} accept=".csv,.txt,text/csv" onText={setText} />
          <PrefillButton onClick={() => setText(EXAMPLE.places)} />
        </div>
        <Field label={tr('One place per line', 'Un lieu par ligne')} hint={tr('The first line names the columns. Only the name, the latitude and the longitude are required.', 'La première ligne nomme les colonnes. Seuls le nom, la latitude et la longitude sont obligatoires.')}>
          <textarea value={text} spellCheck={false} placeholder="nom;latitude;longitude;categorie;adresse;telephone;horaires;id;groupe;couleur;icone" onChange={(event) => setText(event.target.value)} />
        </Field>
        {skipped > 0 && <Notice tone="warn">{plural(skipped, tr('line skipped', 'ligne ignorée'), tr('lines skipped', 'lignes ignorées'))}{tr(': the name or the position is missing.', ' : il manque le nom ou la position.')}</Notice>}
        <div className="row end">
          <Button onClick={onClose}>{tr('Close', 'Fermer')}</Button>
          <Button look="main" busy={busy} disabled={places.length === 0} onClick={() => void send()}>{tr('Save', 'Enregistrer')} {places.length > 0 && plural(places.length, tr('place', 'lieu'), tr('places', 'lieux'))}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function PlaceForm({ draft, country, groups, categories, onClose, onSaved }: { draft: Draft; country: string; groups: string[]; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: draft.name ?? '', categorySlug: draft.categorySlug ?? 'boutique-kiosque', address: draft.address ?? '', phone: draft.phone ?? '',
    website: draft.website ?? '', openingHours: draft.openingHours ?? '', latitude: String(draft.latitude), longitude: String(draft.longitude),
  });
  const [mark, setMark] = useState(() => markOf(draft.tags, form.categorySlug));
  // Without an icon of its own, the place follows its category.
  const shown = { ...mark, icon: Object.hasOwn(MARK_ICONS, mark.icon) ? mark.icon : form.categorySlug };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bind = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm((all) => ({ ...all, [key]: event.target.value })) });
  const save = async () => {
    setBusy(true);
    setError(null);
    const { latitude, longitude, ...texts } = form;
    const place: CustomPlaceInput = { externalId: draft.externalId ?? crypto.randomUUID(), latitude: Number(latitude), longitude: Number(longitude), ...texts, tags: tagsOf(shown, draft.tags ?? {}) };
    try {
      const { outside } = await admin.savePlaces(country, [place]);
      if (outside) throw new Error(tr('This point is outside the installed country. The place was not saved.', 'Ce point est en dehors du pays installé. Le lieu n\'a pas été enregistré.'));
      toast(tr('Place saved', 'Lieu enregistré'));
      onSaved();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return (
    <Dialog title={draft.externalId ? tr('Edit the place', 'Modifier le lieu') : tr('New place', 'Nouveau lieu')} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <Field label={tr('Name', 'Nom')}><input type="text" required maxLength={200} {...bind('name')} /></Field>
        <Field label={tr('Category', 'Catégorie')}><select {...bind('categorySlug')}>{categories.map((slug) => <option key={slug} value={slug}>{categoryLabel(slug)}</option>)}</select></Field>
        <MarkFields value={shown} onChange={setMark} groups={groups} usualIcon={form.categorySlug} />
        <Field label={tr('Address', 'Adresse')}><input type="text" maxLength={300} {...bind('address')} /></Field>
        <div className="columns">
          <Field label={tr('Phone', 'Téléphone')}><input type="tel" maxLength={64} {...bind('phone')} /></Field>
          <Field label={tr('Website', 'Site')}><input type="text" maxLength={300} {...bind('website')} /></Field>
        </div>
        <Field label={tr('Opening hours', 'Horaires')} hint={tr('OpenStreetMap format, for example Mo-Sa 08:00-20:00', 'Format OpenStreetMap, par exemple Mo-Sa 08:00-20:00')}><input type="text" maxLength={200} {...bind('openingHours')} /></Field>
        <div className="columns">
          <Field label="Latitude"><input type="number" step="any" min={-90} max={90} required {...bind('latitude')} /></Field>
          <Field label="Longitude"><input type="number" step="any" min={-180} max={180} required {...bind('longitude')} /></Field>
        </div>
        {error && <Failure text={error} />}
        <div className="row end"><Button onClick={onClose}>{tr('Close', 'Fermer')}</Button><Button look="main" type="submit" busy={busy}>{tr('Save', 'Enregistrer')}</Button></div>
      </form>
    </Dialog>
  );
}
