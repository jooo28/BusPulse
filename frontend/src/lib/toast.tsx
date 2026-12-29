import { CircleCheck } from 'lucide-react';
import { AnimatePresence, domAnimation, LazyMotion } from 'framer-motion';
import * as m from 'framer-motion/m';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

const VISIBLE_MS = 4500;
type Toast = { id: number; text: string };
const ToastContext = createContext<((text: string) => void) | null>(null);

/** Confirms that something finished. Errors stay next to the control that caused them. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const show = useCallback((text: string) => setToast((current) => ({ id: (current?.id ?? 0) + 1, text })), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-[2000] flex justify-center md:bottom-6">
        <LazyMotion features={domAnimation} strict>
          <AnimatePresence mode="wait">
            {toast && (
              <m.p
                key={toast.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="flex items-center gap-2.5 rounded-md bg-navy px-4 py-3 font-semibold text-white shadow-lift dark:bg-[#e9ecf8] dark:text-navy"
              >
                <CircleCheck className="size-5 shrink-0 text-lime dark:text-navy" aria-hidden />
                {toast.text}
              </m.p>
            )}
          </AnimatePresence>
        </LazyMotion>
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider');
  return show;
}
