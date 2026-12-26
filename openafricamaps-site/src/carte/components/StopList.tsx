import { ArrowDown, ArrowUp, X } from 'lucide-react';
import type { Stop } from '../lib/state';
import { IconButton } from './ui';
import { SearchField } from './SearchField';
import { tr } from '../lib/i18n';

/** Editable stops of a trip: departure, steps, destination. */
export function StopList({ stops, onChange }: { stops: Stop[]; onChange: (stops: Stop[]) => void }) {
  const update = (index: number, change: Partial<Stop>) =>
    onChange(stops.map((stop, i) => (i === index ? { ...stop, ...change } : stop)));
  const swap = (index: number) => {
    const next = [...stops];
    [next[index], next[index + 1]] = [next[index + 1], next[index]];
    onChange(next);
  };
  return (
    <ol className="stack">
      {stops.map((stop, index) => {
        const last = index === stops.length - 1;
        const label = index === 0 ? tr('Start', 'Départ') : last ? tr('Destination', 'Arrivée') : tr(`Stop ${index}`, `Étape ${index}`);
        return (
          <li key={stop.id} className="stop">
            <span className="number" aria-hidden>{index + 1}</span>
            <SearchField
              label={label} placeholder={label} value={stop.name} withPosition
              onPick={(found) => update(index, { name: found.title, point: found.point })}
              onClear={() => update(index, { name: '', point: null })}
            />
            <span className="row" style={{ gap: 0, flexWrap: 'nowrap' }}>
              {stops.length > 2 && (
                <IconButton label={tr(`Remove: ${label}`, `Retirer : ${label}`)} onClick={() => onChange(stops.filter((_, i) => i !== index))}><X size={18} /></IconButton>
              )}
              {last ? (
                <IconButton label={tr(`Move up: ${label}`, `Monter : ${label}`)} onClick={() => swap(index - 1)}><ArrowUp size={18} /></IconButton>
              ) : (
                <IconButton label={tr(`Move down: ${label}`, `Descendre : ${label}`)} onClick={() => swap(index)}><ArrowDown size={18} /></IconButton>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
