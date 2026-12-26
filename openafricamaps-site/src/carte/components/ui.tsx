import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, CircleAlert, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { create } from './toast';
import type { TransportMode } from '@openafricamaps/sdk';
import { type Tone } from '../lib/labels';
import type { ModeFallback } from '@openafricamaps/sdk';
import { modeLabel } from '../lib/labels';
import { modesOf, service } from '../lib/service';
import { tr } from '../lib/i18n';

export { create as toast };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: 'main' | 'soft' | 'plain' | 'danger'; busy?: boolean };

export function Button({ look = 'soft', busy, className = '', children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`button button-${look} ${className}`} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy && <LoaderCircle className="spin" size={18} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...rest} />;
}

export function Page({ title, back, actions, children }: { title: string; back?: () => void; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="page">
      <header className="page-head">
        {back && (
          <IconButton label={tr('Back', 'Retour')} onClick={back}>
            <ArrowLeft size={20} />
          </IconButton>
        )}
        <h1>{title}</h1>
        {actions}
      </header>
      {children}
    </div>
  );
}

export function Section({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      {(title || actions) && (
        <div className="section-head">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Notice({ tone = 'neutral', children }: { tone?: 'neutral' | 'warn' | 'bad'; children: ReactNode }) {
  const Icon = tone === 'bad' ? CircleAlert : tone === 'warn' ? TriangleAlert : Info;
  return (
    <div className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function Failure({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <Notice tone="bad">
      {text}
      {retry && (
        <button type="button" className="link" onClick={retry}>
          {tr('Try again', 'Réessayer')}
        </button>
      )}
    </Notice>
  );
}

export const Loading = ({ text = tr('Loading', 'Chargement') }: { text?: string }) => (
  <p className="loading" role="status">
    <LoaderCircle className="spin" size={18} aria-hidden /> {text}
  </p>
);

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`badge badge-${tone}`}>{children}</span>
);

export function Chip({ on, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <button type="button" className="chip" aria-pressed={on} {...rest}>
      {children}
    </button>
  );
}

export function Tabs<T extends string>({ value, options, onChange, label }: {
  value: T; options: Array<{ id: T; label: string }>; onChange: (value: T) => void; label: string;
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={option.id === value} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ModePicker({ value, onChange }: { value: TransportMode; onChange: (mode: TransportMode) => void }) {
  const modes = modesOf(service.use());
  if (modes.length < 2) return null;
  return (
    <div className="modes" style={{ gridTemplateColumns: `repeat(${modes.length}, 1fr)` }} role="group" aria-label={tr('Means of transport', 'Moyen de transport')}>
      {modes.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
          <Icon size={20} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

export function FallbackNotice({ fallback }: { fallback?: ModeFallback }) {
  if (!fallback) return null;
  return (
    <Notice tone="warn">
      {tr(
        `This service has no engine for “${modeLabel(fallback.requested).toLowerCase()}”. The result is for “${modeLabel(fallback.used).toLowerCase()}”: check that the road suits you.`,
        `Ce service n'a pas de moteur « ${modeLabel(fallback.requested).toLowerCase()} ». Le calcul est fait pour « ${modeLabel(fallback.used).toLowerCase()} » : vérifiez que la route convient.`,
      )}
    </Notice>
  );
}

export function Switch({ checked, onChange, disabled, children }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} className="dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="page-head">
        <h2>{title}</h2>
        <IconButton label={tr('Close', 'Fermer')} onClick={onClose}>
          <X size={20} />
        </IconButton>
      </header>
      {children}
    </dialog>
  );
}

/** Asks before something slow or impossible to undo. */
export function Confirm({ title, text, action, danger, onConfirm, onClose, busy }: {
  title: string; text: ReactNode; action: string; danger?: boolean; onConfirm: () => void; onClose: () => void; busy?: boolean;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="stack">
        <div>{text}</div>
        <div className="row end">
          <Button onClick={onClose}>{tr('Cancel', 'Annuler')}</Button>
          <Button look={danger ? 'danger' : 'main'} onClick={onConfirm} busy={busy}>
            {action}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
