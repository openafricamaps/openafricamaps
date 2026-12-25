import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { categoryIcon } from '../lib/labels';
import { MARK_COLORS, markIcon, type Mark } from '../lib/marks';
import { distance } from '../lib/format';

export function FoundIcon({ category, icon, mark }: { category?: string | null; icon?: LucideIcon; mark?: Mark }) {
  const Icon = icon ?? (mark ? markIcon(mark.icon) : categoryIcon(category));
  return (
    <span className={mark ? 'found-icon found-mark' : 'found-icon'} style={mark && { background: MARK_COLORS[mark.color].value }} aria-hidden>
      <Icon size={18} />
    </span>
  );
}

export function FoundRow({ title, subtitle, category, icon, mark, meters, aside, onClick }: {
  title: string; subtitle: string; category?: string | null; icon?: LucideIcon; mark?: Mark; meters?: number; aside?: ReactNode; onClick: () => void;
}) {
  return (
    <li>
      <button type="button" className="found" onClick={onClick}>
        <FoundIcon category={category} icon={icon} mark={mark} />
        <span className="grow">
          <span className="title">{title}</span>
          <span className="subtitle">{subtitle}</span>
        </span>
        <span className="aside">
          {meters !== undefined && <span>{distance(meters)}</span>}
          {aside}
        </span>
      </button>
    </li>
  );
}
