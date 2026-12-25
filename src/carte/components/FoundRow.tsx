import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { categoryIcon } from '../lib/labels';
import { distance } from '../lib/format';

export function FoundIcon({ category, icon }: { category?: string | null; icon?: LucideIcon }) {
  const Icon = icon ?? categoryIcon(category);
  return (
    <span className="found-icon" aria-hidden>
      <Icon size={18} />
    </span>
  );
}

export function FoundRow({ title, subtitle, category, icon, meters, aside, onClick }: {
  title: string; subtitle: string; category?: string | null; icon?: LucideIcon; meters?: number; aside?: ReactNode; onClick: () => void;
}) {
  return (
    <li>
      <button type="button" className="found" onClick={onClick}>
        <FoundIcon category={category} icon={icon} />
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
