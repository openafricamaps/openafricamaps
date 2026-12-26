import { Switch } from '../components/ui';
import { byGroup } from '../lib/marks';
import { sharedPlaces } from '../lib/shared-places';
import { favorites, hiddenMarks, markKey } from '../lib/state';
import { tr } from '../lib/i18n';

/** Shows or hides the favourites and the places of the operator, group by group. */
export function MarkToggles() {
  const hidden = hiddenMarks.use();
  const rows = [
    ...byGroup(sharedPlaces.use(), (place) => place.group).map(({ group, items }) => ({ key: markKey('place', group), label: group || tr('Added places', 'Lieux ajoutés'), count: items.length })),
    ...byGroup(favorites.use(), (item) => item.group).map(({ group, items }) => ({ key: markKey('favorite', group), label: group ? tr(`Favorites: ${group}`, `Favoris : ${group}`) : tr('Favorites', 'Favoris'), count: items.length })),
  ];
  if (rows.length === 0) return null;
  return (
    <div className="mark-toggles" role="group" aria-label={tr('Markers shown', 'Repères affichés')}>
      {rows.map(({ key, label, count }) => (
        <Switch key={key} checked={!hidden.includes(key)} onChange={(on) => hiddenMarks.set((list) => (on ? list.filter((item) => item !== key) : [...list, key]))}>
          {label} <span className="hint">{count}</span>
        </Switch>
      ))}
    </div>
  );
}
