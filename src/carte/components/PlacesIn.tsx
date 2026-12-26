import { useMemo, useState } from 'react';
import { categoryLabel } from '../lib/labels';
import { oam } from '../lib/oam';
import { go } from '../lib/route';
import { fromPlace } from '../lib/search';
import { useAsync, useDebounced } from '../lib/useAsync';
import { FoundRow } from './FoundRow';
import { Failure, Loading, Notice, Section } from './ui';
import { tr } from '../lib/i18n';

/** The places of an area or of a locality, by name and by category. */
export function PlacesIn({ within }: { within: { area: string } | { locality: string } }) {
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const q = useDebounced(text.trim(), 250);
  const key = JSON.stringify(within);
  const categories = useAsync(() => oam().categories().then(({ data }) => data), []);
  const places = useAsync(
    () => oam().places({ ...within, q: q || undefined, category: category || undefined, limit: 50 }).then((answer) => answer.data),
    [key, q, category],
  );
  const rows = useMemo(() => (places.data ?? []).map((place) => ({ id: place.id, ...fromPlace(place) })), [places.data]);
  return (
    <Section title={tr('Places', 'Lieux')}>
      <div className="columns">
        <input type="text" aria-label={tr('Place name', 'Nom du lieu')} placeholder={tr('Place name', 'Nom du lieu')} value={text} onChange={(event) => setText(event.target.value)} />
        <select aria-label={tr('Place category', 'Catégorie de lieu')} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">{tr('All categories', 'Toutes les catégories')}</option>
          {categories.data?.map((item) => <option key={item.slug} value={item.slug}>{categoryLabel(item.slug, item.name)}</option>)}
        </select>
      </div>
      {places.error && <Failure text={places.error} retry={places.reload} />}
      {places.loading && <Loading />}
      {places.data?.length === 0 && !places.loading && <Notice>{tr('No known place here.', 'Aucun lieu connu ici.')}</Notice>}
      <ul className="list">
        {rows.map((row) => <FoundRow key={row.id} title={row.title} subtitle={row.subtitle} category={row.category} onClick={() => go(`/explorer/lieu/${encodeURIComponent(row.id)}`)} />)}
      </ul>
      {rows.length === 50 && <p className="hint">{tr('Only the first 50 are shown. Search by name to find the others.', 'Seuls les 50 premiers sont affichés. Cherchez par nom pour trouver les autres.')}</p>}
    </Section>
  );
}
