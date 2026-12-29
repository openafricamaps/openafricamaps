import { TONES, type Tone } from '@/domain/tones';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from './avatar';

const NAMES = Object.keys(TONES) as Tone[];

/** Les initiales d'une personne, toujours dans la même couleur. */
export function PersonAvatar({ name, className }: { name: string; className?: string }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words.at(-1) : undefined].map((word) => word?.[0] ?? '').join('');
  const sum = [...name].reduce((total, letter) => total + letter.codePointAt(0)!, 0);
  return (
    <Avatar aria-hidden data-tone={NAMES[sum % NAMES.length]} className={cn('size-9', className)}>
      <AvatarFallback className="bg-tone-wash text-xs font-medium text-tone uppercase">{initials}</AvatarFallback>
    </Avatar>
  );
}
