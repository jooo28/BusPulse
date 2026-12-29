import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { RouteName } from '../../components/fleet-ui';
import { Button, EmptyState, ErrorText, IconButton, Loading, Plate, StatusMark } from '../../components/ui';
import type { AdminApi } from '../../lib/api';
import { useFleet } from '../../lib/fleet';
import { useMediaQuery, useResource } from '../../lib/hooks';
import { useSettings } from '../../lib/settings';
import { useToast } from '../../lib/toast';
import type { AdminBus } from '../../lib/types';
import { BusForm } from './BusForm';
import { DeviceKeyDialog } from './DeviceKeyDialog';
import { ConfirmDialog, errorText, PanelHeader } from './shared';

const REFRESH_MS = 15_000;

type OpenDialog =
  | { kind: 'form'; bus: AdminBus | null }
  | { kind: 'delete' | 'replace-key'; bus: AdminBus }
  | { kind: 'key'; bus: AdminBus; deviceKey: string };
type RowProps = { bus: AdminBus; open: (dialog: OpenDialog) => void };

function Actions({ bus, open }: RowProps) {
  const { t } = useSettings();
  return (
    <div className="-mr-2 flex">
      <IconButton label={`${t.admin.edit}: ${bus.name}`} onClick={() => open({ kind: 'form', bus })}><Pencil className="size-4.5" aria-hidden /></IconButton>
      <IconButton label={`${t.admin.newKey}: ${bus.name}`} onClick={() => open({ kind: 'replace-key', bus })}><KeyRound className="size-4.5" aria-hidden /></IconButton>
      <IconButton label={`${t.admin.delete}: ${bus.name}`} onClick={() => open({ kind: 'delete', bus })} className="text-danger hover:bg-danger-soft"><Trash2 className="size-4.5" aria-hidden /></IconButton>
    </div>
  );
}

function Tracking({ bus }: { bus: AdminBus }) {
  const { t } = useSettings();
  return bus.trackingEnabled ? <StatusMark status={bus.status} /> : <span className="font-medium text-muted">{t.admin.paused}</span>;
}

/** What an operator checks first when a bus goes quiet: last contact and battery. */
function Phone({ bus }: { bus: AdminBus }) {
  const { t, format } = useSettings();
  const { now } = useFleet();
  if (!bus.lastReceivedAt) return <span className="text-muted">{t.admin.phoneNever}</span>;
  return (
    <>
      <time dateTime={bus.lastReceivedAt} className="block">{format.ago(bus.lastReceivedAt, now)}</time>
      {bus.battery !== null && <span className="text-sm text-muted">{t.admin.battery(format.percent(bus.battery))}</span>}
    </>
  );
}

const Name = ({ bus }: { bus: AdminBus }) => (
  <>
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold">{bus.name}{bus.plate && <Plate>{bus.plate}</Plate>}</span>
    <span className="text-sm font-normal text-muted">{bus.id}</span>
  </>
);

function BusTable({ buses, open }: { buses: AdminBus[]; open: RowProps['open'] }) {
  const { t } = useSettings();
  return (
    <div className="border-t-2 border-ink">
      <table className="w-full text-left">
        <thead className="border-b border-line text-sm text-muted">
          <tr className="[&>th]:pr-4 [&>th]:py-2.5 [&>th]:font-semibold">
            <th scope="col">{t.board.bus}</th>
            <th scope="col">{t.admin.route}</th>
            <th scope="col">{t.board.status}</th>
            <th scope="col">{t.admin.phone}</th>
            <th scope="col">{t.admin.key}</th>
            <th scope="col"><span className="sr-only">{t.admin.actions}</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {buses.map((bus) => (
            <tr key={bus.id} className="align-top transition-colors duration-100 hover:bg-sunken [&>*]:pr-4 [&>*]:py-3">
              <th scope="row"><Name bus={bus} /></th>
              <td>{bus.route ? <RouteName route={bus.route} /> : <span className="text-muted">{t.admin.noRoute}</span>}</td>
              <td><Tracking bus={bus} /></td>
              <td><Phone bus={bus} /></td>
              <td className="narrow text-muted">…{bus.deviceKeyHint}</td>
              <td className="w-0 py-1.5!"><Actions bus={bus} open={open} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-sm text-muted">{label}</dt><dd>{children}</dd></div>;
}

function BusCards({ buses, open }: { buses: AdminBus[]; open: RowProps['open'] }) {
  const { t } = useSettings();
  return (
    <ul className="divide-y divide-line border-t-2 border-ink">
      {buses.map((bus) => (
        <li key={bus.id} className="py-3">
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><Name bus={bus} /></div><Actions bus={bus} open={open} /></div>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
            <Detail label={t.board.status}><Tracking bus={bus} /></Detail>
            <Detail label={t.admin.phone}><Phone bus={bus} /></Detail>
            <Detail label={t.admin.route}>{bus.route ? <RouteName route={bus.route} /> : t.admin.noRoute}</Detail>
            <Detail label={t.admin.key}>…{bus.deviceKeyHint}</Detail>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function BusesPanel({ admin }: { admin: AdminApi }) {
  const { t } = useSettings();
  const toast = useToast();
  const isWide = useMediaQuery('(min-width: 60rem)');
  const loadBuses = useCallback((signal: AbortSignal) => admin.buses(signal), [admin]);
  const loadRoutes = useCallback((signal: AbortSignal) => admin.routes(signal), [admin]);
  const { data, error, reload } = useResource(loadBuses, REFRESH_MS);
  const routes = useResource(loadRoutes);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  const failure = error ?? routes.error;

  return (
    <section>
      <PanelHeader title={t.admin.buses}>
        <Button variant="primary" disabled={!routes.data} onClick={() => setDialog({ kind: 'form', bus: null })}><Plus className="size-4.5" aria-hidden />{t.admin.addBus}</Button>
      </PanelHeader>
      {failure && <div className="mb-4"><ErrorText>{errorText(t, failure)}</ErrorText></div>}
      {!data && !error && <Loading />}
      {data?.buses.length === 0 && <EmptyState title={t.admin.noBuses} body={t.admin.noBusesBody} />}
      {data && data.buses.length > 0 && (isWide ? <BusTable buses={data.buses} open={setDialog} /> : <BusCards buses={data.buses} open={setDialog} />)}

      {dialog?.kind === 'form' && (
        <BusForm
          bus={dialog.bus}
          routes={routes.data?.routes ?? []}
          onClose={close}
          onSubmit={async (input) => {
            const saved = dialog.bus ? await admin.updateBus(input) : await admin.createBus(input);
            reload();
            toast(t.admin.saved(saved.bus.name));
            setDialog(saved.deviceKey ? { kind: 'key', bus: saved.bus, deviceKey: saved.deviceKey } : null);
          }}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={t.admin.deleteBus(dialog.bus.name)}
          body={t.admin.deleteBusBody}
          note={dialog.bus.trackingEnabled ? t.admin.deleteBusAlternative : undefined}
          action={t.admin.delete}
          onClose={close}
          onConfirm={async () => {
            await admin.deleteBus(dialog.bus.id);
            close();
            toast(t.admin.deleted(dialog.bus.name));
            reload();
          }}
        />
      )}
      {dialog?.kind === 'replace-key' && (
        <ConfirmDialog
          title={t.admin.newKeyTitle(dialog.bus.name)}
          body={t.admin.newKeyBody}
          action={t.admin.replaceKey}
          onClose={close}
          onConfirm={async () => {
            const { bus, deviceKey } = await admin.replaceKey(dialog.bus.id);
            reload();
            if (deviceKey) setDialog({ kind: 'key', bus, deviceKey });
          }}
        />
      )}
      {dialog?.kind === 'key' && <DeviceKeyDialog bus={dialog.bus} deviceKey={dialog.deviceKey} onClose={close} />}
    </section>
  );
}
