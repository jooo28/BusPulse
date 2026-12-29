import { useState, type ReactNode } from 'react';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Button, ErrorText } from '../../components/ui';
import { ApiError } from '../../lib/api';
import type { Messages } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';

export const SLUG = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const toSlug = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

export const errorText = (t: Messages, error: unknown) =>
  (error instanceof ApiError && t.serverErrors[error.code]) || t.serverErrorFallback;

/** Tracks one server action at a time and keeps its error, in the reader's language. */
export function useAction() {
  const { t } = useSettings();
  const [failure, setFailure] = useState<unknown>(null);
  const [isBusy, setIsBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    setIsBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (reason) {
      setFailure(reason);
    } finally {
      setIsBusy(false);
    }
  };
  return { error: failure ? errorText(t, failure) : '', code: failure instanceof ApiError ? failure.code : '', isBusy, run };
}

/** Moves to the first field that needs attention once its message is on screen. */
export function focusFirstError(form: HTMLFormElement) {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
}

type ConfirmProps = { title: string; body: string; note?: string; action: string; onConfirm: () => Promise<void>; onClose: () => void };

export function ConfirmDialog({ title, body, note, action, onConfirm, onClose }: ConfirmProps) {
  const { t } = useSettings();
  const { error, isBusy, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-3 px-5 py-5">
        <p>{body}</p>
        {note && <p className="text-muted">{note}</p>}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
      <DialogActions>
        <Button variant="danger" busy={isBusy} onClick={() => run(onConfirm)}>{action}</Button>
        <Button onClick={onClose}>{t.cancel}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function PanelHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl">{title}</h2>
      {children}
    </div>
  );
}
