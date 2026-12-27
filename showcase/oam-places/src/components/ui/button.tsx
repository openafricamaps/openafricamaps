'use client';

import type { ComponentProps } from 'react';
import { Button as MotionButton } from '@/components/keyframery/button';
import { cn } from '@/lib/utils';
import { buttonStyles, type Look } from './button-styles';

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
        // Aplats : ni reflet ni relief.
        'bg-none shadow-none! dark:bg-none dark:shadow-none! data-disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
