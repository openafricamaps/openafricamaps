import { CircleAlert, Info, RotateCw, TriangleAlert, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type ComponentType, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/keyframery/alert';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/keyframery/alert-dialog';
import { Badge } from '@/components/keyframery/badge';
import { Button } from '@/components/keyframery/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/keyframery/dialog';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/keyframery/empty';
import { NativeSelect, NativeSelectOption } from '@/components/keyframery/native-select';
import { Skeleton } from '@/components/keyframery/skeleton';
import { Switch } from '@/components/keyframery/switch';
import { toast } from '@/components/keyframery/toast';
import { errorText } from '@/lib/http';
import { tr } from '@/lib/i18n';
import type { Tone } from '@/lib/labels';
import { follow, hrefOf } from '@/lib/route';
import { cn } from '@/lib/utils';

/** `wide`: for a page that is mostly a map. */
export function Page({ title, text, actions, wide, children }: { title: string; text?: ReactNode; actions?: ReactNode; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Administration OpenAfricaMaps`;
  }, [title]);
  return (
    <div className={cn('mx-auto grid w-full grid-cols-1 gap-6', wide ? 'max-w-[1500px]' : 'max-w-[1040px]')}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="max-w-[62ch]">
          <h1 className="text-[22px] leading-7 font-semibold tracking-tight">{title}</h1>
          {text && <p className="mt-1 text-[14px] leading-5 text-muted-foreground">{text}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

/** `flush`: the content draws its own margins, as a table or a list does. */
export function Panel({ title, text, actions, flush, children }: { title?: string; text?: ReactNode; actions?: ReactNode; flush?: boolean; children: ReactNode }) {
  return (
    <section className="@container min-w-0 overflow-hidden rounded-[16px] bg-card shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.03)]">
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div className="max-w-[70ch]">
            {title && <h2 className="text-[15px] leading-5 font-semibold tracking-tight">{title}</h2>}
            {text && <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{text}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={flush ? '' : cn('px-5 pb-5', !title && !actions && 'pt-5')}>{children}</div>
    </section>
  );
}

export const Rows = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-border border-t border-border">{children}</ul>
);

/** One line of a list: what it is on the left, its state or its control on the right. */
export function Row({ title, text, icon: Icon, onOpen, children }: { title: ReactNode; text?: ReactNode; icon?: ComponentType<{ className?: string }>; onOpen?: () => void; children?: ReactNode }) {
  const main = (
    <>
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-muted text-muted-foreground">
          <Icon className="size-[18px]" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-5 font-medium">{title}</span>
        {text && <span className="block text-[13px] leading-5 text-muted-foreground">{text}</span>}
      </span>
    </>
  );
  return (
    <li className="flex min-h-14 items-center gap-3 px-5 py-2.5 has-[>button:hover]:bg-foreground/[0.025]">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="-my-1 -ml-1 flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-[10px] p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {main}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{main}</div>
      )}
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </li>
  );
}

const TONES: Record<Tone, { variant: 'secondary' | 'success' | 'destructive'; className?: string }> = {
  neutral: { variant: 'secondary', className: '[--badge-face:var(--muted)] [--badge-ink:var(--muted-foreground)]' },
  active: { variant: 'secondary', className: '[--badge-face:var(--accent)] [--badge-ink:var(--primary)] dark:[--badge-ink:var(--ring)]' },
  good: { variant: 'success' },
  bad: { variant: 'destructive' },
  warn: { variant: 'secondary', className: '[--badge-face:#f7ecd0] [--badge-ink:#6e4b00] dark:[--badge-face:#3a2d10] dark:[--badge-ink:#e6bd5c]' },
};
export const Status = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <Badge dot={tone !== 'neutral'} {...TONES[tone]}>
    {children}
  </Badge>
);

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warn'; title?: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'warn' ? TriangleAlert : Info;
  return (
    <Alert role="note" className={tone === 'warn' ? '[&>svg]:bg-[#f7ecd0]! [&>svg]:text-[#6e4b00]! dark:[&>svg]:bg-[#3a2d10]! dark:[&>svg]:text-[#e6bd5c]!' : ''}>
      <Icon />
      {title && <AlertTitle>{title}</AlertTitle>}
      <AlertDescription className={title ? '' : 'pt-1'}>
        {children && <div>{children}</div>}
        {action}
      </AlertDescription>
    </Alert>
  );
}

export function Failure({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription className="pt-1">
        <p>{text}</p>
        {retry && (
          <Button size="sm" onClick={retry}>
            <RotateCw /> {tr('Try again', 'Réessayer')}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

export const Loading = ({ lines = 3 }: { lines?: number }) => (
  <div className="grid gap-3 px-5 py-5" role="status" aria-label={tr('Loading', 'Chargement')}>
    {Array.from({ length: lines }, (_, i) => (
      <Skeleton key={i} className={cn('h-10 rounded-[10px]', i % 2 ? 'w-4/5' : 'w-full')} />
    ))}
  </div>
);

export const Nothing = ({ icon: Icon, title, children, action }: { icon: ComponentType; title: string; children?: ReactNode; action?: ReactNode }) => (
  <Empty className="py-10">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Icon />
      </EmptyMedia>
      <EmptyTitle>{title}</EmptyTitle>
      {children && <EmptyDescription>{children}</EmptyDescription>}
    </EmptyHeader>
    {action && <EmptyContent>{action}</EmptyContent>}
  </Empty>
);

interface ControlProps {
  id: string;
  'aria-describedby'?: string;
}
/** A label, a control and what helps to fill it in. */
export function Labeled({ label, hint, className, children }: { label: string; hint?: ReactNode; className?: string; children: (control: ControlProps) => ReactNode }) {
  const id = useId();
  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] leading-5 font-medium">
        {label}
      </label>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && (
        <p id={`${id}-hint`} className="text-[12px] leading-[1.45] text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Choice({ value, options, onChange, ...props }: { value: string; options: Record<string, string>; onChange: (value: string) => void; id?: string; 'aria-label'?: string; 'aria-describedby'?: string; wrapperClassName?: string; required?: boolean }) {
  return (
    <NativeSelect value={value} onValueChange={onChange} valueClassName="leading-5!" {...props}>
      {Object.entries(options).map(([id, label]) => (
        <NativeSelectOption key={id} value={id}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

export function Toggle({ label, text, checked, disabled, onChange }: { label: ReactNode; text?: ReactNode; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={cn('flex min-w-0 items-center justify-between gap-6', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
      <span className="min-w-0">
        <span className={cn('block text-[14px] leading-5 font-medium', disabled && 'text-muted-foreground')}>{label}</span>
        {text && <span className="block text-[13px] leading-5 text-muted-foreground">{text}</span>}
      </span>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </label>
  );
}

/** Mounted only while it is needed; it leaves with its animation, then calls `onClose`. */
export function Modal({ title, text, wide, onClose, children }: { title: string; text?: ReactNode; wide?: boolean; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(true), []);
  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(shown) => !shown && onClose()}>
      <DialogBackdrop />
      <DialogContent className={wide ? '[--dialog-width:640px]' : '[--dialog-width:480px]'}>
        <DialogHeader className="pr-8">
          <DialogTitle>{title}</DialogTitle>
          {text && <DialogDescription>{text}</DialogDescription>}
        </DialogHeader>
        <div className="mt-5 grid grid-cols-1 gap-5">{children(() => setOpen(false))}</div>
        <DialogClose variant="icon" aria-label={tr('Close', 'Fermer')} />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Sends the form it is in, also with the Enter key. It shows that it is busy,
 * and refuses a second press, until `onSend` is over.
 */
export function SubmitButton({ onSend, ...props }: { onSend: () => Promise<void> } & Omit<ComponentProps<typeof Button>, 'onClick' | 'type'>) {
  return (
    <Button
      variant="primary"
      {...props}
      type="submit"
      onClick={(event) => {
        event.preventDefault();
        const form = event.currentTarget.closest('form');
        return !form || form.noValidate || form.reportValidity() ? onSend() : undefined;
      }}
    />
  );
}

export interface Question {
  title: string;
  text: ReactNode;
  action: string;
  danger?: boolean;
  /** What to do on yes; a failure is shown, and the question stays. */
  run: () => Promise<unknown>;
}
export function Confirm({ question, onClose }: { question: Question; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setOpen(true), []);
  const accept = async () => {
    setBusy(true);
    try {
      await question.run();
      setOpen(false);
    } catch (error) {
      failed(error);
    }
    setBusy(false);
  };
  return (
    <AlertDialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(shown) => !shown && onClose()}>
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{question.title}</AlertDialogTitle>
          <AlertDialogDescription>{question.text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose disabled={busy}>{tr('Back', 'Retour')}</AlertDialogClose>
          <Button variant={question.danger ? 'destructive' : 'primary'} onClick={accept}>
            {question.action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const done = (message: string, description?: string) => void toast.success(message, { description });
export const failed = (error: unknown) =>
  void toast.error(tr('Not done', "Ce n'est pas fait"), { description: errorText(error) });

export function FileButton({ label, onText }: { label: string; onText: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,.txt,text/csv,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          file?.text().then(onText, failed);
        }}
      />
      <Button onClick={() => input.current?.click()}>
        <Upload /> {label}
      </Button>
    </>
  );
}

export const Go = ({ to, children }: { to: string; children: ReactNode }) => (
  <a
    href={hrefOf(to)}
    onClick={(event) => follow(event, to)}
    className="rounded-[4px] font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring dark:text-ring"
  >
    {children}
  </a>
);

export async function copy(text: string, message: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    done(message);
  } catch {
    // Refused outside https: the text stays selectable on the page.
    failed(new Error(tr('Select the text and copy it by hand.', 'Sélectionnez le texte et copiez-le à la main.')));
  }
}
