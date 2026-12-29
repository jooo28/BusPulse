import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BusBoard } from '../components/BusBoard';
import { Corridor } from '../components/Corridor';
import { byFreshness, ConnectionNote, FleetGate, STATUSES, StatusSelect, useRouteEnds, type StatusChoice } from '../components/fleet-ui';
import { Button, EmptyState, Loading, SearchField, SelectField, StatusGlyph } from '../components/ui';
import { api } from '../lib/api';
import { useFleet } from '../lib/fleet';
import { matchesSearch } from '../lib/fleet-state';
import { usePageTitle, useResource } from '../lib/hooks';
import { useSettings } from '../lib/settings';
import type { Bus, MapRoute } from '../lib/types';

const SIGNAL_MINUTES = 60;
const REFRESH_MS = 30_000;
const NO_ROUTE = '-';

const loadActivity = (signal: AbortSignal) => api.activity(SIGNAL_MINUTES, signal);

/** The fleet as four measured lines. Pressing one filters the board below. */
function Tally({ buses, value, onChange }: { buses: Bus[]; value: StatusChoice; onChange: (value: StatusChoice) => void }) {
  const { t, format } = useSettings();
  return (
    <section aria-labelledby="fleet" className="grid grid-cols-[auto_1fr] items-end gap-x-6 sm:gap-x-10">
      <h2 id="fleet" className="pb-2 text-base font-semibold tracking-normal text-muted">
        <span className="display block text-[clamp(4.5rem,11vw,8rem)] leading-[0.8] text-ink">{format.number(buses.length)}</span>{' '}
        <span className="mt-4 block">{t.operations.registered}</span>
      </h2>
      <ul>
        {STATUSES.map((status) => {
          const total = buses.filter((bus) => bus.status === status).length;
          return (
            <li key={status} className="border-t border-line last:border-b">
              <button
                type="button"
                aria-pressed={value === status}
                onClick={() => onChange(value === status ? 'all' : status)}
                className="grid min-h-11 w-full grid-cols-[1fr_2rem] items-center gap-x-3 px-2 text-left font-semibold hover:bg-sunken aria-pressed:bg-ink aria-pressed:text-surface sm:grid-cols-[9.5rem_1fr_2rem]"
              >
                <span className="flex items-center gap-2"><span className="grid size-5 place-items-center rounded-full in-aria-pressed:bg-surface"><StatusGlyph status={status} /></span>{t.status[status]}</span>
                <span aria-hidden className="h-2.5 bg-sunken max-sm:hidden in-aria-pressed:bg-surface/25"><span className="block h-full bg-cobalt in-aria-pressed:bg-surface" style={{ width: `${(total / buses.length) * 100}%` }} /></span>
                <span className="text-right text-lg font-bold">{format.number(total)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RouteOverview({ routes, buses }: { routes: MapRoute[]; buses: Bus[] }) {
  const { t, format } = useSettings();
  const ends = useRouteEnds();
  return (
    <section>
      <h2 className="mb-4 text-xl">{t.operations.routes}</h2>
      <ul className="flex flex-col gap-10">
        {routes.map((route) => {
          const assigned = buses.filter((bus) => bus.route?.id === route.id);
          const [from, to] = ends(route);
          return (
            <li key={route.id}>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 border-t border-line pt-3">
                <h3 className="text-base"><Link to={`/routes/${route.id}`} className="inline-block py-1 underline underline-offset-4">{t.routes.fromTo(from, to)}</Link></h3>
                <p className="text-muted">{t.operations.liveOf(format.number(assigned.filter((bus) => bus.status === 'online').length), format.number(assigned.length))}</p>
              </div>
              <Corridor route={route} buses={assigned} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RecentActivity() {
  const { t, format } = useSettings();
  const { now } = useFleet();
  const load = useCallback((signal: AbortSignal) => api.overview(signal), []);
  const { data } = useResource(load, REFRESH_MS);
  if (!data) return <Loading />;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6"><h2 className="text-xl">{t.operations.log}</h2><p className="text-muted">{t.operations.logCount(format.number(data.updatesLast24h))}</p></div>
      {data.recent.length === 0 ? <p className="text-muted">{t.operations.noLog}</p> : (
        <div className="overflow-x-auto" role="region" aria-label={t.operations.log} tabIndex={0}>
          <table className="w-full text-left">
            <thead className="text-sm text-muted"><tr className="[&>th]:pb-2 [&>th]:font-semibold [&>th]:not-last:pr-4"><th scope="col">{t.bus.time}</th><th scope="col">{t.board.bus}</th><th scope="col" className="text-right">{t.bus.speed}</th><th scope="col" className="text-right max-sm:hidden">{t.bus.coordinates}</th></tr></thead>
            <tbody>
              {data.recent.map((point) => (
                <tr key={point.busId + point.recordedAt} className="border-t border-line [&>td]:py-2 [&>td]:not-last:pr-4">
                  <td className="whitespace-nowrap">{format.moment(point.recordedAt, now)}</td>
                  <td><Link to={`/bus/${point.busId}`} className="-my-1 inline-block py-1 font-semibold underline-offset-4 hover:underline">{point.busName}</Link></td>
                  <td className="text-right whitespace-nowrap">{point.speedKmh !== null && format.speed(point.speedKmh)}</td>
                  <td className="narrow text-right text-muted max-sm:hidden">{format.coordinates(point.lat, point.lng)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Content() {
  const { buses, routes } = useFleet();
  const { t } = useSettings();
  const ends = useRouteEnds();
  const { data: activity } = useResource(loadActivity, REFRESH_MS);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusChoice>('all');
  const [routeId, setRouteId] = useState('');
  const shown = useMemo(
    () => buses
      .filter((bus) => matchesSearch(bus, query) && (status === 'all' || bus.status === status) && (!routeId || (bus.route?.id ?? NO_ROUTE) === routeId))
      .sort(byFreshness),
    [buses, query, status, routeId],
  );
  const clear = () => {
    setQuery('');
    setStatus('all');
    setRouteId('');
  };
  return (
    <div className="flex flex-col gap-14">
      <Tally buses={buses} value={status} onChange={setStatus} />
      <section>
        <h2 className="mb-4 text-xl">{t.operations.board}</h2>
        <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <SearchField label={t.live.searchLabel} placeholder={t.live.search} value={query} onChange={(event) => setQuery(event.target.value)} />
          <StatusSelect buses={buses} value={status} onChange={setStatus} />
          <SelectField label={t.operations.routeFilter} isLabelHidden value={routeId} onChange={(event) => setRouteId(event.target.value)}>
            <option value="">{t.operations.allRoutes}</option>
            {routes?.map((route) => <option key={route.id} value={route.id}>{ends(route).join(' – ')}</option>)}
            <option value={NO_ROUTE}>{t.operations.noRoute}</option>
          </SelectField>
        </div>
        {shown.length > 0 ? <BusBoard buses={shown} activity={activity} /> : (
          <EmptyState title={t.empty.noMatch} body={t.empty.noMatchBody}><Button onClick={clear}>{t.empty.clear}</Button></EmptyState>
        )}
        <p className="mt-3 text-sm text-muted">{t.operations.signalNote}</p>
      </section>
      {routes && routes.length > 0 && <RouteOverview routes={routes} buses={buses} />}
      <RecentActivity />
    </div>
  );
}

export default function Operations() {
  const { t } = useSettings();
  usePageTitle(t.operations.title);
  return (
    <div className="wrap flex-1 pt-8 pb-16 sm:pt-12">
      <div className="mb-9 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h1 className="text-3xl">{t.operations.title}</h1><ConnectionNote /></div>
      <FleetGate><Content /></FleetGate>
    </div>
  );
}
