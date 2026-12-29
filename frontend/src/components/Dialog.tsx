import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useSettings } from '../lib/settings';
import { IconButton } from './ui';

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Forms open as a drawer, so the list they belong to stays in view. */
  isDrawer?: boolean;
};

const SHAPE = {
  drawer: 'my-0 mr-0 ml-auto h-dvh max-h-none w-full max-w-none md:w-[36rem] motion-safe:animate-[drawer-in_160ms_ease-out]',
  dialog: 'm-auto max-h-[min(92dvh,52rem)] w-[min(34rem,calc(100vw-1.5rem))] rounded-md',
};

/** Native modal dialog: focus trap, Escape and inert background come built in. */
export function Dialog({ title, onClose, children, isDrawer = false }: Props) {
  const { t } = useSettings();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`overflow-y-auto bg-surface p-0 text-ink shadow-lift ${isDrawer ? SHAPE.drawer : SHAPE.dialog}`}
    >
      <div className={`flex flex-col ${isDrawer ? 'min-h-full' : ''}`}>
        <div className="on-midnight sticky top-0 z-10 flex items-center justify-between gap-4 bg-midnight py-2 pr-2 pl-5 text-white">
          <h2 id={titleId} className="text-lg">{title}</h2>
          <IconButton label={t.close} onClick={onClose} className="hover:bg-white/15"><X className="size-5" aria-hidden /></IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 mt-auto flex flex-wrap gap-2 border-t border-line bg-surface px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}
