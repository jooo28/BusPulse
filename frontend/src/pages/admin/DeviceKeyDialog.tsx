import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Button } from '../../components/ui';
import { API_URL } from '../../lib/api';
import { gpsLoggerUrl } from '../../lib/gpslogger';
import { useSettings } from '../../lib/settings';
import type { AdminBus } from '../../lib/types';

type Props = { bus: AdminBus; deviceKey: string; onClose: () => void };
const HIDDEN_KEY = '••••••••••••';

export function DeviceKeyDialog({ bus, deviceKey, onClose }: Props) {
  const { t } = useSettings();
  const [isShown, setIsShown] = useState(false);
  const [hasTaken, setHasTaken] = useState(false);
  const [isWarning, setIsWarning] = useState(false);
  const origin = API_URL || window.location.origin;
  const isLocal = /^https?:\/\/(localhost|127\.)/.test(origin);
  // The key is shown once by the server, so leaving without it needs a second press.
  const close = () => (hasTaken || isWarning ? onClose() : setIsWarning(true));

  return (
    <Dialog title={t.admin.keyTitle(bus.name)} onClose={close}>
      <div className="flex flex-col gap-4 px-5 py-5">
        <p>{t.admin.keyIntro}</p>
        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-base"><KeyRound className="size-4.5 text-muted" aria-hidden />{t.admin.keyAddress}</h3>
            <Button
              variant="quiet"
              className="-mr-2 px-2"
              onClick={() => {
                setIsShown(!isShown);
                setHasTaken(true);
              }}
            >
              {isShown ? <EyeOff className="size-4.5" aria-hidden /> : <Eye className="size-4.5" aria-hidden />}
              {isShown ? t.admin.keyHide : t.admin.keyShow}
            </Button>
          </div>
          <code data-testid="gps-url" className={`block border border-line-strong bg-page p-3 font-sans narrow text-sm break-all ${isShown ? 'select-all' : 'select-none'}`}>
            {gpsLoggerUrl(origin, bus.id, isShown ? deviceKey : HIDDEN_KEY)}
          </code>
          <p className="mt-2 text-sm text-muted">{t.admin.keyOnce}</p>
        </div>
        <ol className="flex list-decimal flex-col gap-1.5 border-t border-line pt-4 pl-5">
          {t.admin.keySteps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        {isLocal && <p className="border-l-4 border-late bg-late-soft px-3 py-2.5">{t.admin.keyLocal}</p>}
      </div>
      <DialogActions>
        {isWarning && !hasTaken && <p role="alert" className="w-full border-l-4 border-danger bg-danger-soft px-3 py-2.5 text-danger">{t.admin.keyNotCopied}</p>}
        <CopyButton variant="primary" text={gpsLoggerUrl(origin, bus.id, deviceKey)} label={t.admin.copy} copiedLabel={t.admin.copied} onCopied={() => setHasTaken(true)} />
        <Button onClick={close}>{isWarning && !hasTaken ? t.admin.keyCloseAnyway : t.admin.done}</Button>
      </DialogActions>
    </Dialog>
  );
}
