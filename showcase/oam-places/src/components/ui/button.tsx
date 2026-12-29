'use client';

import type { ComponentProps } from 'react';
import { Button as MotionButton } from '@/components/keyframery/button';
import { cn } from '@/lib/utils';
import { buttonStyles, type Look } from './button-styles';

/** Le bouton Keyframery peint lui-même son survol : on lui donne la teinte de chaque allure. */
const FACES: Partial<Record<NonNullable<Look['look']>, string>> = {
  primary:
    '[--button-face:var(--primary)] hover:[--button-face:color-mix(in_srgb,var(--primary)_88%,var(--foreground))]',
  danger: 'hover:[--button-face:color-mix(in_srgb,var(--destructive)_10%,transparent)]',
};

/** Le bouton Keyframery : pression, et attente quand `onClick` rend une promesse. */
export function Button({
  look,
  size,
  className,
  ...props
}: Omit<ComponentProps<typeof MotionButton>, 'size' | 'variant' | 'className'> & Look & { className?: string }) {
  return (
    <MotionButton
      variant="ghost"
      className={cn(
        buttonStyles({ look, size }),
        FACES[look ?? 'primary'],
        // Aplats : ni reflet ni relief.
        'bg-none shadow-none! dark:bg-none dark:shadow-none! data-disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
