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
    if (!country) return toast('Installez d\'abord un pays.');
    if (found.length === 0) return toast('Aucun lieu reconnu. Il faut les colonnes nom, latitude et longitude.');
    try {
      let outside = 0;
      for (let from = 0; from < found.length; from += PER_REQUEST) {
        outside += (await admin.savePlaces(country, found.slice(from, from + PER_REQUEST))).outside;
      }
      toast(`${plural(found.length - outside, 'lieu enregistré', 'lieux enregistrés')}${skipped + outside ? `, ${plural(skipped + outside, 'ligne ignorée', 'lignes ignorées')}` : ''}`);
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
    <Section title="Mes lieux" actions={<Button look="main" onClick={() => setDraft(mapCenter())}><Plus size={18} aria-hidden /> Ajouter</Button>}>
      <p className="hint">Vos boutiques, dépôts ou points relais. Touchez la carte pour en placer un. Tous les visiteurs les voient sur la carte, et ils restent quand les données du pays sont mises à jour.</p>
      <Button onClick={() => setListing(true)}>Ajouter une liste ou un fichier</Button>
      {(countries.data?.length ?? 0) > 1 && (
        <Field label="Pays des lieux ajoutés">
          <select value={country} onChange={(event) => setChosen(event.target.value)}>
            {countries.data?.map((item) => <option key={item.code} value={item.code}>{countryName(item.code)}</option>)}
          </select>
        </Field>
      )}
      <div className="columns">
        <input type="text" aria-label="Filtrer par nom" placeholder="Filtrer par nom" value={text} onChange={(event) => setText(event.target.value)} />
        <select aria-label="Catégorie" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">Toutes les catégories</option>
          {categories.data?.map((item) => <option key={item.slug} value={item.slug}>{categoryLabel(item.slug, item.name)}</option>)}
        </select>
      </div>
      {places.error && <Failure text={places.error} retry={places.reload} />}
      {!places.data && places.loading && <Loading />}
      {places.data?.length === 0 && <Notice>Aucun lieu à vous pour l'instant.</Notice>}
      <ul className="stack">
        {places.data?.map((place) => (
          <li key={place.externalId} className="row">
            <button type="button" className="found grow" onClick={() => { showPoint(place); setDraft(place); }}>
              <FoundIcon mark={look(place)} />
              <span className="grow"><span className="title">{place.name}</span><span className="subtitle">{[look(place).group, categoryLabel(place.categorySlug)].filter(Boolean).join(' · ')}</span></span>
            </button>
            <IconButton label={`Supprimer ${place.name}`} onClick={() => setRemoving(place)}><Trash2 size={18} /></IconButton>
          </li>
        ))}
      </ul>
      {draft && country && <PlaceForm key={draft.externalId ?? 'new'} draft={draft} country={country} groups={groupsOf(places.data?.map(look) ?? [])} categories={categories.data?.map((item) => item.slug) ?? []} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); reload(); }} />}
      {listing && <ListForm onClose={() => setListing(false)} onSend={importFile} />}
      {removing && <Confirm title={`Supprimer « ${removing.name} » ?`} text="Le lieu disparaît de la recherche. Pour le remettre, il faudra le saisir de nouveau." action="Supprimer" danger onConfirm={() => void remove()} onClose={() => setRemoving(null)} />}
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
    <Dialog title="Ajouter une liste de lieux" onClose={onClose}>
      <div className="stack">
        <div className="row">
          <FileButton label="Ouvrir un CSV" accept=".csv,.txt,text/csv" onText={setText} />
          <PrefillButton onClick={() => setText(EXAMPLE.places)} />
        </div>
        <Field label="Un lieu par ligne" hint="La première ligne nomme les colonnes. Seuls le nom, la latitude et la longitude sont obligatoires.">
          <textarea value={text} spellCheck={false} placeholder="nom;latitude;longitude;categorie;adresse;telephone;horaires;id;groupe;couleur;icone" onChange={(event) => setText(event.target.value)} />
        </Field>
        {skipped > 0 && <Notice tone="warn">{plural(skipped, 'ligne ignorée', 'lignes ignorées')} : il manque le nom ou la position.</Notice>}
        <div className="row end">
          <Button onClick={onClose}>Fermer</Button>
          <Button look="main" busy={busy} disabled={places.length === 0} onClick={() => void send()}>Enregistrer {places.length > 0 && plural(places.length, 'lieu', 'lieux')}</Button>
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
      if (outside) throw new Error("Ce point est en dehors du pays installé. Le lieu n'a pas été enregistré.");
      toast('Lieu enregistré');
      onSaved();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return (
    <Dialog title={draft.externalId ? 'Modifier le lieu' : 'Nouveau lieu'} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <Field label="Nom"><input type="text" required maxLength={200} {...bind('name')} /></Field>
        <Field label="Catégorie"><select {...bind('categorySlug')}>{categories.map((slug) => <option key={slug} value={slug}>{categoryLabel(slug)}</option>)}</select></Field>
        <MarkFields value={shown} onChange={setMark} groups={groups} usualIcon={form.categorySlug} />
        <Field label="Adresse"><input type="text" maxLength={300} {...bind('address')} /></Field>
        <div className="columns">
          <Field label="Téléphone"><input type="tel" maxLength={64} {...bind('phone')} /></Field>
          <Field label="Site"><input type="text" maxLength={300} {...bind('website')} /></Field>
        </div>
        <Field label="Horaires" hint="Format OpenStreetMap, par exemple Mo-Sa 08:00-20:00"><input type="text" maxLength={200} {...bind('openingHours')} /></Field>
        <div className="columns">
          <Field label="Latitude"><input type="number" step="any" min={-90} max={90} required {...bind('latitude')} /></Field>
          <Field label="Longitude"><input type="number" step="any" min={-180} max={180} required {...bind('longitude')} /></Field>
        </div>
        {error && <Failure text={error} />}
        <div className="row end"><Button onClick={onClose}>Fermer</Button><Button look="main" type="submit" busy={busy}>Enregistrer</Button></div>
      </form>
    </Dialog>
  );
}
