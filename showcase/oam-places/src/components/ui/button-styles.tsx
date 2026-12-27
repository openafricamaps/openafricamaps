import Link from 'next/link';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * L'allure des boutons du guide : aplats, 44 px de haut pour le doigt. Les
 * boutons et les liens qui leur ressemblent la partagent.
 */
const LOOKS = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/88',
  millet: 'bg-millet text-millet-ink hover:bg-millet/88',
  outline:
    'bg-transparent text-foreground ring-1 ring-inset ring-input hover:bg-accent hover:text-accent-foreground',
  quiet: 'bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground',
  danger: 'bg-transparent text-destructive ring-1 ring-inset ring-destructive/60 hover:bg-destructive/10',
} as const;

const SIZES = {
  md: 'h-11 px-5 text-[0.9375rem]',
  sm: 'h-9 px-3.5 text-sm',
  icon: 'size-11 px-0',
} as const;

export interface Look {
  look?: keyof typeof LOOKS;
  size?: keyof typeof SIZES;
}

export function buttonStyles({ look = 'primary', size = 'md' }: Look = {}, className?: string) {
  return cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors [&_svg]:size-[1.125rem] [&_svg]:shrink-0',
    LOOKS[look],
    SIZES[size],
    className,
  );
}

export function LinkButton({ look, size, className, ...props }: ComponentProps<typeof Link> & Look) {
  return <Link className={buttonStyles({ look, size }, className)} {...props} />;
}
