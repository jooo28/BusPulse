import type { ReactNode } from 'react';
import { useFleet } from '../lib/fleet';
import { routePosition, stopsAhead, type StopAhead } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { Bus, BusRoute, Stop, TrackingStatus } from '../lib/types';
import { Button, EmptyState, Loading, SelectField } from './ui';

export const STATUSES: TrackingStatus[] = ['online', 'stale', 'offline', 'waiting'];
export type StatusChoice = TrackingStatus | 'all';

export const byFreshness = (a: Bus, b: Bus) =>
  STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) ||
  (b.location?.recordedAt ?? '').localeCompare(a.location?.recordedAt ?? '');

export function useStopName() {
  const { lang } = useSettings();
  return (stop: Stop) => (lang === 'bn' && stop.nameBn) || stop.name;
}

/** The two ends of a route in the reader's language. */
export function useRouteEnds() {
  const stopName = useStopName();
  return (route: BusRoute): [string, string] => {
    const first = route.stops[0];
    const last = route.stops.at(-1);
    return first && last && first !== last ? [stopName(first), stopName(last)] : [route.origin, route.destination];
  };
}

export function RouteName({ route }: { route: BusRoute }) {
  const { lang } = useSettings();
  if (lang === 'bn' && route.nameBn) return <>{route.nameBn}</>;
  return <>{route.origin} – {route.destination}</>;
}

/** Speed belongs to a moment, so it is shown only while that moment is now. */
export function LastSpeed({ bus }: { bus: Bus }) {
  const { format } = useSettings();
  if (bus.status !== 'online' || bus.location?.speedKmh == null) return null;
  return <>{format.speed(bus.location.speedKmh)}</>;
}

export function LastUpdate({ bus }: { bus: Bus }) {
  const { format } = useSettings();
  const { now } = useFleet();
  if (!bus.location) return null;
  return <time dateTime={bus.location.recordedAt}>{format.ago(bus.location.recordedAt, now)}</time>;
}

/** "At Bhulta" or "Between Bhulta and Madhabdi", when the GPS fix supports it. */
export function RoutePositionText({ bus }: { bus: Bus }) {
  const { t } = useSettings();
  const stopName = useStopName();
  const position = routePosition(bus);
  if (!position) return null;
  return <>{position.kind === 'at' ? t.position.at(stopName(position.stop)) : t.position.between(stopName(position.from), stopName(position.to))}</>;
}

export function StopDistance({ ahead }: { ahead: StopAhead }) {
  const { format } = useSettings();
  const stopName = useStopName();
  return <>{stopName(ahead.stop)} <span className="font-normal text-muted">{format.distance(ahead.metres)}</span></>;
}

/** Absent when the direction or the road is unknown, never guessed. */
export function NextStop({ bus }: { bus: Bus }) {
  const { next } = stopsAhead(bus);
  return next && <StopDistance ahead={next} />;
}

export function StatusSelect({ buses, value, onChange }: { buses: Bus[]; value: StatusChoice; onChange: (value: StatusChoice) => void }) {
  const { t, format } = useSettings();
  const count = (status: TrackingStatus) => buses.filter((bus) => bus.status === status).length;
  return (
    <SelectField label={t.live.filter} isLabelHidden value={value} onChange={(event) => onChange(event.target.value as StatusChoice)}>
      <option value="all">{t.live.all} ({format.number(buses.length)})</option>
      {STATUSES.map((status) => <option key={status} value={status}>{t.status[status]} ({format.number(count(status))})</option>)}
    </SelectField>
  );
}

type GateProps = { children: ReactNode; className?: string; isPageTitle?: boolean };
/** Handles loading, failure and "no buses yet" once for every fleet view. */
export function FleetGate({ children, className = '', isPageTitle = false }: GateProps) {
  const { phase, buses, refresh } = useFleet();
  const { t } = useSettings();
  if (phase === 'loading') return <Loading className={className} />;
  if (phase === 'error') {
    return (
      <div className={className} role="alert">
        <EmptyState isPageTitle={isPageTitle} title={t.error.title} body={t.error.body}>
          <Button variant="primary" onClick={refresh}>{t.retry}</Button>
        </EmptyState>
      </div>
    );
  }
  if (buses.length === 0) {
    return <div className={className}><EmptyState isPageTitle={isPageTitle} title={t.empty.title} body={t.empty.body} /></div>;
  }
  return children;
}

export function ConnectionNote() {
  const { connection, phase } = useFleet();
  const { t } = useSettings();
  if (phase !== 'ready') return null;
  return (
    <p role="status" className={`text-sm ${connection === 'offline' ? 'font-semibold text-danger' : 'text-muted'}`}>
      {t.connection[connection]}
    </p>
  );
}
