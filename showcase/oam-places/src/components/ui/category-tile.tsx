import { toneOf } from '@/domain/tones';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './icons';

const SIZES = {
  sm: 'size-8 rounded-md [&_svg]:size-4',
  md: 'size-10 rounded-lg [&_svg]:size-5',
  lg: 'size-14 rounded-xl [&_svg]:size-7',
};

/** L'icône d'une catégorie, dans la couleur de sa famille. */
export function CategoryTile({
  category,
  size = 'md',
  solid,
  className,
}: {
  category: string | null | undefined;
  size?: keyof typeof SIZES;
  solid?: boolean;
  className?: string;
}) {
  return (
    <span
      data-tone={toneOf(category)}
      className={cn(
        'grid shrink-0 place-items-center',
        solid ? 'bg-tone text-tone-ink' : 'bg-tone-wash text-tone',
        SIZES[size],
        className,
      )}
    >
      <CategoryIcon category={category} />
    </span>
  );
}
