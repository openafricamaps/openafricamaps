import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const LOOK = {
  olive: 'bg-olive text-olive-ink hover:opacity-90',
  stop: 'bg-stop text-stop-ink hover:opacity-90',
  line: 'border border-field bg-surface text-ink hover:bg-sunk',
  bare: 'text-ink hover:bg-sunk',
};
export const button = (look: keyof typeof LOOK = 'line', className?: string) =>
  cn(
    'inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 font-semibold whitespace-nowrap transition-[background-color,opacity,scale] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
    LOOK[look],
    className,
  );
export const Button = ({ look, className, type = 'button', ...rest }: ComponentProps<'button'> & { look?: keyof typeof LOOK }) => (
  <button type={type} className={button(look, className)} {...rest} />
);

export const field = 'w-full rounded-md border border-field bg-surface px-3 text-ink placeholder:text-soft aria-invalid:border-stop';
export const Input = ({ className, ...rest }: ComponentProps<'input'>) => <input className={cn(field, 'h-11', className)} {...rest} />;
export const Textarea = ({ className, ...rest }: ComponentProps<'textarea'>) => <textarea className={cn(field, 'min-h-28 py-2.5', className)} {...rest} />;
