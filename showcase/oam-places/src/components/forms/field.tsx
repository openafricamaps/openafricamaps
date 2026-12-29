'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { FieldDescription, FieldError, FieldLabel, Field as FieldRoot } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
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
    <FieldRoot data-invalid={!!error} className={cn('gap-2', className)}>
      <FieldLabel htmlFor={id}>
        <span>
          {label}
          {optional && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
        </span>
      </FieldLabel>
      {help && (
        <FieldDescription id={`${id}-aide`} className="mt-0! max-w-[60ch]">
          {help}
        </FieldDescription>
      )}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {error && (
        <FieldError id={`${id}-erreur`} className="font-medium">
          {error}
        </FieldError>
      )}
    </FieldRoot>
  );
}

/* Les champs de shadcn/ui, à la hauteur des boutons du guide. */
const control = 'bg-card text-foreground shadow-none';

export function TextInput({ className, ...props }: ComponentProps<typeof Input>) {
  return <Input className={cn(control, 'h-11 md:h-10', className)} {...props} />;
}

export function TextArea({ className, ...props }: ComponentProps<typeof Textarea>) {
  return <Textarea className={cn(control, 'min-h-20', className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<typeof NativeSelect>) {
  return <NativeSelect className={cn(control, 'h-11 cursor-pointer md:h-10', className)} {...props} />;
}
