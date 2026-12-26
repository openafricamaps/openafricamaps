import { useId } from 'react';
import { Check } from 'lucide-react';
import { MARK_COLORS, MARK_ICONS, markIcon, type Mark, type MarkColor } from '../lib/marks';
import { Chip, Field } from './ui';
import { tr } from '../lib/i18n';

/** Group, colour and icon of a mark. `usualIcon` is the one used when none is chosen. */
export function MarkFields({ value, onChange, groups, usualIcon }: {
  value: Mark; onChange: (mark: Mark) => void; groups: string[]; usualIcon?: string;
}) {
  const list = useId();
  const icons = Object.entries(MARK_ICONS).map(([id, { label }]) => ({ id, label }));
  if (usualIcon) icons.unshift({ id: usualIcon, label: tr('The one of the category', 'Celle de la catégorie') });
  return (
    <>
      <Field label={tr('Group', 'Groupe')} hint={tr('Optional. One press shows or hides a whole group on the map.', 'Facultatif. Un groupe se montre ou se cache d\'un seul geste sur la carte.')}>
        <input
          type="text" maxLength={60} placeholder={tr('For example Depots or Clients', 'Par exemple Dépôts ou Clients')} value={value.group}
          onChange={(event) => onChange({ ...value, group: event.target.value })}
        />
      </Field>
      {groups.length > 0 && (
        <div className="chips" role="group" aria-label={tr('Already created', 'Déjà créés')}>
          {groups.map((group) => <Chip key={group} on={value.group === group} onClick={() => onChange({ ...value, group: value.group === group ? '' : group })}>{group}</Chip>)}
        </div>
      )}
      <fieldset className="choice">
        <legend className="field-label">{tr('Color', 'Couleur')}</legend>
        {(Object.keys(MARK_COLORS) as MarkColor[]).map((color) => (
          <label key={color} className="swatch" title={MARK_COLORS[color].label} style={{ background: MARK_COLORS[color].value }}>
            <input type="radio" name={`${list}-color`} checked={value.color === color} onChange={() => onChange({ ...value, color })} aria-label={MARK_COLORS[color].label} />
            {value.color === color && <Check size={18} aria-hidden />}
          </label>
        ))}
      </fieldset>
      <fieldset className="choice">
        <legend className="field-label">{tr('Icon', 'Icône')}</legend>
        {icons.map(({ id, label }) => {
          const Icon = markIcon(id);
          const on = value.icon === id;
          return (
            <label key={id} className="swatch swatch-icon" title={label} style={on ? { background: MARK_COLORS[value.color].value, color: '#fff' } : undefined}>
              <input type="radio" name={`${list}-icon`} checked={on} onChange={() => onChange({ ...value, icon: id })} aria-label={label} />
              <Icon size={18} aria-hidden />
            </label>
          );
        })}
      </fieldset>
    </>
  );
}
