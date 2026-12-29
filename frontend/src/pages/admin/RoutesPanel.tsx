import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Button, EmptyState, ErrorText, IconButton, Loading } from '../../components/ui';
import type { AdminApi } from '../../lib/api';
import { useResource } from '../../lib/hooks';
import { isLocated, roadMetres } from '../../lib/route-position';
import { useSettings } from '../../lib/settings';
import { useToast } from '../../lib/toast';
import type { AdminRoute } from '../../lib/types';
import { RouteForm } from './RouteForm';
import { ConfirmDialog, errorText, PanelHeader } from './shared';

type OpenDialog = { kind: 'form'; route: AdminRoute | null } | { kind: 'delete'; route: AdminRoute };

export function RoutesPanel({ admin }: { admin: AdminApi }) {
  const { t, format } = useSettings();
  const toast = useToast();
  const load = useCallback((signal: AbortSignal) => admin.routes(signal), [admin]);
  const { data, error, reload } = useResource(load);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  const finish = (message: string) => {
    close();
    toast(message);
    reload();
  };

  return (
    <section>
      <PanelHeader title={t.admin.routes}>
        <Button variant="primary" onClick={() => setDialog({ kind: 'form', route: null })}><Plus className="size-4.5" aria-hidden />{t.admin.addRoute}</Button>
      </PanelHeader>
      {error && <div className="mb-4"><ErrorText>{errorText(t, error)}</ErrorText></div>}
      {!data && !error && <Loading />}
      {data?.routes.length === 0 && <EmptyState title={t.admin.noRoutes} body={t.admin.noRoutesBody} />}
      {data && data.routes.length > 0 && (
        <div className="border-t-2 border-ink">
          <table className="w-full text-left">
            <thead className="border-b border-line text-sm text-muted">
              <tr className="[&>th]:pr-4 [&>th]:py-2.5 [&>th]:font-semibold">
                <th scope="col">{t.admin.route}</th>
                <th scope="col" className="max-md:hidden">{t.admin.ends}</th>
                <th scope="col" className="max-sm:hidden">{t.admin.stops}</th>
                <th scope="col">{t.admin.road}</th>
                <th scope="col" className="max-sm:hidden">{t.admin.busCount}</th>
                <th scope="col"><span className="sr-only">{t.admin.actions}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.routes.map((route) => (
                <tr key={route.id} className="align-top transition-colors duration-100 hover:bg-sunken [&>*]:pr-4 [&>*]:py-3">
                  <th scope="row">
                    <span className="block text-base font-bold">{route.name}</span>
                    <span className="text-sm font-normal text-muted">{route.id}</span>
                  </th>
                  <td className="max-md:hidden">{route.origin} – {route.destination}</td>
                  <td className="max-sm:hidden">{format.number(route.stops.length)}</td>
                  <td>{route.path ? format.distance(roadMetres(route) ?? 0) : <span className="text-muted">{t.admin.noRoad}</span>}</td>
                  <td className="max-sm:hidden">{format.number(route.busCount)}</td>
                  <td className="w-0 py-1.5!">
                    <div className="-mr-2 flex">
                      <IconButton label={`${t.admin.edit}: ${route.name}`} onClick={() => setDialog({ kind: 'form', route })}><Pencil className="size-4.5" aria-hidden /></IconButton>
                      <IconButton label={`${t.admin.delete}: ${route.name}`} onClick={() => setDialog({ kind: 'delete', route })} className="text-danger hover:bg-danger-soft"><Trash2 className="size-4.5" aria-hidden /></IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog?.kind === 'form' && (
        <RouteForm
          route={dialog.route}
          onClose={close}
          onSubmit={async (input) => {
            const { route } = await (dialog.route ? admin.updateRoute(input) : admin.createRoute(input));
            const needsRoad = route.stops.filter(isLocated).length > 1 && !route.path;
            finish(needsRoad ? t.admin.savedWithoutRoad(input.name) : t.admin.saved(input.name));
          }}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={t.admin.deleteRoute(dialog.route.name)}
          body={t.admin.deleteRouteBody}
          action={t.admin.delete}
          onClose={close}
          onConfirm={async () => {
            await admin.deleteRoute(dialog.route.id);
            finish(t.admin.deleted(dialog.route.name));
          }}
        />
      )}
    </section>
  );
}
