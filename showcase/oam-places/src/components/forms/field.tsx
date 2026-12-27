'use client';

import { ChevronDown } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Control {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}

/** Un nom, une aide, un champ, une erreur : reliés pour les lecteurs d'écran. */
export function Field({
  label,
  help,
  error,
  optional,
  className,
  children,
}: {
  label: ReactNode;
  help?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: (control: Control) => ReactNode;
}) {
  const id = useId();
  const described = [help && `${id}-aide`, error && `${id}-erreur`].filter(Boolean).join(' ');
  return (
    <div className={className}>
      <label htmlFor={id} className="font-semibold">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
      </label>
      {help && (
        <p id={`${id}-aide`} className="mt-0.5 max-w-[56ch] text-[0.9375rem] text-muted-foreground">
          {help}
        </p>
      )}
      <div className="mt-2">
        {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      </div>
      {error && (
        <p id={`${id}-erreur`} role="alert" className="mt-1.5 text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const control =
  'block w-full rounded-md bg-card px-3.5 text-base ring-1 ring-inset ring-input transition-shadow placeholder:text-muted-foreground hover:ring-foreground/50 aria-invalid:ring-2 aria-invalid:ring-destructive';

export function TextInput({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-11', className)} {...props} />;
}

export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-20 resize-y py-2.5 leading-normal', className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block">
      <select className={cn(control, 'h-11 cursor-pointer appearance-none pr-9', className)} {...props} />
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
    </span>
  );
}
