'use client';

import { Switch as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Switch({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      className={cn(
        'peer data-[state=checked]:bg-leaf data-[state=unchecked]:bg-input focus-visible:ring-ring/60 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <Primitive.Thumb className="bg-card pointer-events-none block size-5 rounded-full transition-transform data-[state=checked]:translate-x-5 dark:bg-white" />
    </Primitive.Root>
  );
}
