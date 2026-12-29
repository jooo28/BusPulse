import { X } from 'lucide-react';
import { lazy, Suspense, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { BusBoard } from '../components/BusBoard';
import { BusReadout, WhereIsIt } from '../components/BusReadout';
import { byFreshness, ConnectionNote, FleetGate, RouteName, STATUSES, StatusSelect, type StatusChoice } from '../components/fleet-ui';
import { Button, ButtonLink, EmptyState, IconButton, Loading, Plate, SearchField, StatusMark } from '../components/ui';
import { useFleet, useRoutesOf } from '../lib/fleet';
import { matchesSearch } from '../lib/fleet-state';
import { usePageTitle } from '../lib/hooks';
import { useSettings } from '../lib/settings';
import type { Bus } from '../lib/types';

const LiveMap = lazy(() => import('../components/LiveMap'));

function Inspector({ bus, onClose }: { bus: Bus; onClose: () => void }) {
  const { t } = useSettings();
  return (
    <aside aria-label={bus.name} className="shrink-0 bg-surface px-4 py-3 md:w-84 md:overflow-y-auto md:border-l md:border-line md:px-5 md:py-4 md:motion-safe:animate-[panel-in_160ms_ease-out]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <h2 className="text-xl">{bus.name}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><StatusMark status={bus.status} />{bus.plate && <Plate>{bus.plate}</Plate>}</p>
        </div>
        <IconButton label={t.live.closeBus} onClick={onClose} className="-mt-1 -mr-2 hover:bg-sunken"><X className="size-5" aria-hidden /></IconButton>
      </div>
      {bus.route && <p className="mt-1 text-muted"><RouteName route={bus.route} /></p>}
      <div className="mt-4 mb-4"><WhereIsIt bus={bus} /></div>
      <BusReadout bus={bus} />
      <ButtonLink to={`/bus/${bus.id}`} variant="primary" className="mt-4 w-full">{t.live.details}</ButtonLink>
    </aside>
  );
}

export default function Live() {
  const { buses, phase } = useFleet();
  const { t } = useSettings();
  usePageTitle(t.live.title);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const status: StatusChoice = STATUSES.find((name) => name === params.get('status')) ?? 'all';
  const selected = buses.find((bus) => bus.id === params.get('bus'));
  const routes = useRoutesOf(selected);

  const update = (changes: Record<string, string | null>, replace = false) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      return next;
    }, { replace });

  const found = useMemo(() => buses.filter((bus) => matchesSearch(bus, query)).sort(byFreshness), [buses, query]);
  const shown = useMemo(() => found.filter((bus) => status === 'all' || bus.status === status), [found, status]);
  const onMap = useMemo(() => (selected && !shown.includes(selected) ? [...shown, selected] : shown), [shown, selected]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 shrink-0 basis-[42%] md:flex-1">
        <Suspense fallback={<Loading className="flex-1 bg-map" />}>
          <LiveMap buses={onMap} routes={routes} selectedId={selected?.id ?? null} onSelect={(id) => update({ bus: id })} className="min-w-0 flex-1" />
        </Suspense>
        {selected && <div className="hidden md:flex"><Inspector key={selected.id} bus={selected} onClose={() => update({ bus: null })} /></div>}
      </div>

      <section aria-label={t.live.board} className="flex min-h-0 flex-1 flex-col border-t border-line bg-page md:max-h-[42%] md:flex-none max-md:overflow-y-auto">
        {selected && <div className="md:hidden"><h1 className="sr-only">{t.live.title}</h1><Inspector key={selected.id} bus={selected} onClose={() => update({ bus: null })} /></div>}
        <div className={selected ? 'contents max-md:hidden' : 'contents'}>
          <div className="grid gap-x-3 gap-y-2.5 px-4 pt-3 pb-3 md:grid-cols-[1fr_minmax(12rem,22rem)_auto] md:items-center md:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 md:justify-start"><h1 className="text-xl whitespace-nowrap">{t.live.title}</h1><ConnectionNote /></div>
            {phase === 'ready' && buses.length > 0 && (
              <div className="contents max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-2">
                <SearchField label={t.live.searchLabel} placeholder={t.live.search} value={query} onChange={(event) => update({ q: event.target.value }, true)} />
                <StatusSelect buses={found} value={status} onChange={(value) => update({ status: value === 'all' ? null : value }, true)} />
              </div>
            )}
          </div>
          <div className="min-h-0 px-4 pb-4 md:overflow-y-auto md:px-6">
            <FleetGate>
              {shown.length > 0 ? <BusBoard buses={shown} onSelect={(id) => update({ bus: id })} /> : (
                <EmptyState title={t.empty.noMatch} body={t.empty.noMatchBody}><Button onClick={() => update({ q: null, status: null }, true)}>{t.empty.clear}</Button></EmptyState>
              )}
            </FleetGate>
          </div>
        </div>
      </section>
    </div>
  );
}
