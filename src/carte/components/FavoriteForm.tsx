import { useState } from 'react';
import type { Mark } from '../lib/marks';
import { favorites, groupsOf, sameSpot, type Favorite } from '../lib/state';
import { MarkFields } from './MarkFields';
import { Button, Dialog, Field, toast } from './ui';

/** Name and look of a favourite. */
export function FavoriteForm({ favorite, onClose }: { favorite: Favorite; onClose: () => void }) {
  const [name, setName] = useState(favorite.name);
  const [mark, setMark] = useState<Mark>({ color: favorite.color, icon: favorite.icon, group: favorite.group });
  const save = () => {
    const changed = { ...favorite, ...mark, group: mark.group.trim(), name: name.trim() || favorite.name };
    favorites.set((list) => list.map((item) => (sameSpot(item, favorite) ? changed : item)));
    toast('Favori enregistré');
    onClose();
  };
  const remove = () => {
    favorites.set((list) => list.filter((item) => !sameSpot(item, favorite)));
    toast('Favori retiré');
    onClose();
  };
  return (
    <Dialog title="Modifier le favori" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <Field label="Nom"><input type="text" maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <MarkFields value={mark} onChange={setMark} groups={groupsOf(favorites.get())} />
        <p className="hint">Vos favoris restent dans ce navigateur : vous seul les voyez.</p>
        <div className="row end">
          <Button look="plain" onClick={remove}>Retirer</Button>
          <Button look="main" type="submit">Enregistrer</Button>
        </div>
      </form>
    </Dialog>
  );
}
