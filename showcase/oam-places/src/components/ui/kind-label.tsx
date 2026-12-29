import { Flag, PencilLine, Plus } from 'lucide-react';
import { KIND_NAMES, type ContributionKind } from '@/domain/contribution';

const LOOK = {
  new_place: { icon: Plus, tone: 'fleuve' },
  edit: { icon: PencilLine, tone: 'or' },
  report: { icon: Flag, tone: 'feuille' },
} as const;

/** Le genre d'une contribution : un signe et son nom, aux couleurs du graphique de la vue d'ensemble. */
export function KindLabel({ kind }: { kind: ContributionKind }) {
  const { icon: Icon, tone } = LOOK[kind];
  return (
    <span className="inline-flex items-center gap-1.5 font-medium">
      <Icon aria-hidden data-tone={tone} className="size-4 text-tone" />
      {KIND_NAMES[kind]}
    </span>
  );
}
