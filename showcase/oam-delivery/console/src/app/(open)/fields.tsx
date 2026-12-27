'use client';

import type { ComponentProps, ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function Field({
  label,
  hint,
  error,
  ...input
}: ComponentProps<'input'> & { label: string; name: string; hint?: string; error?: string }) {
  const note = error ?? hint;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={input.name}>{label}</Label>
      <Input
        id={input.name}
        aria-invalid={!!error}
        aria-describedby={note ? `${input.name}-note` : undefined}
        className="h-12 text-base"
        {...input}
      />
      {note && (
        <p id={`${input.name}-note`} className={error ? 'text-destructive text-[13px]' : 'text-muted-foreground text-[13px]'}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Submit({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" aria-disabled={pending}>
      {pending ? 'Un instant…' : children}
    </Button>
  );
}
