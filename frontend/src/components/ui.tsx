import { LoaderCircle, Search } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useSettings } from '../lib/settings';
import type { TrackingStatus } from '../lib/types';
import { Mark } from './brand';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'inverse';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  secondary: 'border border-line-strong bg-surface text-ink hover:border-ink hover:bg-sunken',
  quiet: 'text-ink hover:bg-sunken',
  danger: 'bg-danger-fill text-white hover:brightness-90',
  /** On midnight surfaces. */
  inverse: 'bg-white text-navy hover:bg-[#dfe4f5]',
};
const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-semibold transition-colors duration-100 disabled:opacity-55';

type ButtonProps = ComponentProps<'button'> & { variant?: Variant; busy?: boolean };

export function Button({ variant = 'secondary', busy = false, className = '', children, disabled, ...props }: ButtonProps) {
  return (
    <button type="button" className={`${BUTTON} ${VARIANTS[variant]} ${className}`} disabled={disabled || busy} {...props}>
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = 'secondary', className = '', ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${BUTTON} ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function ExternalLink({ variant = 'secondary', className = '', ...props }: ComponentProps<'a'> & { variant?: Variant }) {
  return <a target="_blank" rel="noreferrer" className={`${BUTTON} ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function IconButton({ label, className = '', ...props }: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-11 shrink-0 place-items-center rounded-md transition-colors duration-100 disabled:opacity-35 ${className || 'hover:bg-sunken'}`}
      {...props}
    />
  );
}

/** The registration number, set plainly as reference data. */
export function Plate({ children }: { children: ReactNode }) {
  return <span className="inline-block max-w-full rounded-sm border border-line-strong px-1.5 text-sm font-medium break-words">{children}</span>;
}

/** Each state has its own shape, so it can be told apart without colour. */
export function StatusGlyph({ status }: { status: TrackingStatus }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" strokeWidth="2" aria-hidden>
      {status === 'online' && <circle cx="8" cy="8" r="6" className="fill-lime stroke-navy dark:stroke-lime" />}
      {status === 'stale' && <><circle cx="8" cy="8" r="6" className="stroke-late" strokeDasharray="3.1 1.6" /><circle cx="8" cy="8" r="2.5" className="fill-late" /></>}
      {status === 'offline' && <path d="m4 4 8 8M12 4l-8 8" className="stroke-line-strong" />}
      {status === 'waiting' && <circle cx="8" cy="8" r="6" className="stroke-line-strong" strokeDasharray="1 3.71" strokeLinecap="round" />}
    </svg>
  );
}

const STATUS_TEXT: Record<TrackingStatus, string> = {
  online: 'text-ink', stale: 'text-late', offline: 'text-muted', waiting: 'text-muted',
};
export function StatusMark({ status }: { status: TrackingStatus }) {
  const { t } = useSettings();
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${STATUS_TEXT[status]}`}>
      <StatusGlyph status={status} />
      {t.status[status]}
    </span>
  );
}

type EmptyStateProps = { title: string; body: string; isPageTitle?: boolean; children?: ReactNode };
/** The mark with its bars switched off: BUSPULSE is here, the signal is not. */
export function EmptyState({ title, body, isPageTitle = false, children }: EmptyStateProps) {
  const Title = isPageTitle ? 'h1' : 'h2';
  return (
    <div className="flex flex-col items-start gap-3 py-8">
      <Mark className="size-12 text-line-strong opacity-60" />
      <Title className="text-xl">{title}</Title>
      <p className="max-w-[54ch] text-muted">{body}</p>
      {children && <div className="mt-1 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Loading({ className = '' }: { className?: string }) {
  const { t } = useSettings();
  return (
    <div role="status" className={`grid min-h-32 place-items-center py-8 ${className}`}>
      <Mark isLoading className="size-12 text-muted" />
      <span className="sr-only">{t.loading}</span>
    </div>
  );
}

const INPUT =
  'min-h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-ink placeholder:text-muted hover:border-ink aria-invalid:border-2 aria-invalid:border-danger max-md:text-[16px]';

type FieldProps = ComponentProps<'input'> & { label: string; hint?: string; error?: string; isOptional?: boolean };
export function Field({ label, hint, error, isOptional = false, className = '', ...props }: FieldProps) {
  const { t } = useSettings();
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="font-semibold">{label}</label>
        {isOptional && <span className="text-sm text-muted">{t.form.optional}</span>}
      </div>
      <input id={id} aria-describedby={describedBy || undefined} aria-invalid={error ? true : undefined} className={INPUT} {...props} />
      {error && <p id={`${id}-error`} className="text-sm font-semibold text-danger">{error}</p>}
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, isLabelHidden = false, children, className = '', ...props }: ComponentProps<'select'> & { label: string; isLabelHidden?: boolean }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={isLabelHidden ? 'sr-only' : 'font-semibold'}>{label}</label>
      <select id={id} className={`${INPUT} ${className}`} {...props}>{children}</select>
    </div>
  );
}

export function SearchField({ label, className = '', ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" aria-label={label} autoComplete="off" className={`${INPUT} pl-10`} {...props} />
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p role="alert" className="border-l-4 border-danger bg-danger-soft px-3 py-2.5 text-danger">{children}</p>;
}
