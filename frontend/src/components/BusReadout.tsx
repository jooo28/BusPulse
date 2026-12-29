import { useFleet } from '../lib/fleet';
import { usePlaceName } from '../lib/hooks';
import { hasRoad, stopsAhead } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { Bus } from '../lib/types';
import type { ReactNode } from 'react';
import { RoutePositionText, StopDistance, useStopName } from './fleet-ui';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

/** The one thing a passenger came for: where it is, in words. */
export function WhereIsIt({ bus, isLarge = false }: { bus: Bus; isLarge?: boolean }) {
  const { t } = useSettings();
  const { name, isLoading } = usePlaceName(bus);
  if (!bus.location) {
    return <div><p className="text-lg font-semibold">{t.bus.waitingTitle}</p><p className="mt-1 text-muted">{t.bus.waitingBody}</p></div>;
  }
  const note = bus.status === 'stale' ? t.bus.staleNote : bus.status === 'offline' ? t.bus.offlineNote : null;
  const position = <RoutePositionText bus={bus} />;
  return (
    <div>
      <p className="text-sm text-muted">{bus.status === 'online' ? t.bus.now : t.bus.last}</p>
      <p className={`font-bold ${isLarge ? 'text-xl' : 'text-lg'}`}>{isLoading ? <span className="font-normal text-muted">{t.bus.finding}</span> : (name ?? t.bus.noPlaceName)}</p>
      <p className="mt-0.5 empty:hidden">{position}</p>
      {note && <p className={`mt-3 border-l-4 px-3 py-2 ${bus.status === 'stale' ? 'border-late bg-late-soft' : 'border-line-strong bg-sunken'}`}>{note}</p>}
    </div>
  );
}

export function BusReadout({ bus }: { bus: Bus }) {
  const { t, format } = useSettings();
  const { now } = useFleet();
  const stopName = useStopName();
  const { location, route } = bus;
  if (!location) return null;
  const { next, destination, hasArrived } = stopsAhead(bus);
  const isRecent = bus.status === 'online' || bus.status === 'stale';
  return (
    <dl className="border-b border-line">
      <Row label={t.bus.speed}>
        {bus.status === 'online' && location.speedKmh !== null ? format.speed(location.speedKmh) : <span className="font-normal text-muted">{t.bus.speedOld}</span>}
      </Row>
      {next && <Row label={t.bus.next}><StopDistance ahead={next} /></Row>}
      {hasArrived && destination && <Row label={t.bus.arrived}>{stopName(destination.stop)}</Row>}
      {next && destination && next.stop.id !== destination.stop.id && <Row label={t.bus.remaining}><StopDistance ahead={destination} /></Row>}
      {isRecent && route && hasRoad(route) && !destination && (
        <p className="border-t border-line py-2.5 text-sm text-muted">{bus.progress ? t.bus.noDirection : t.bus.offRoad}</p>
      )}
      <Row label={t.bus.updated}><time dateTime={location.recordedAt}>{format.ago(location.recordedAt, now)}<span className="block text-sm font-normal text-muted">{format.moment(location.recordedAt, now)}</span></time></Row>
      {location.accuracyM !== null && <Row label={t.bus.accuracy}>{t.bus.accuracyValue(format.number(location.accuracyM))}</Row>}
      <Row label={t.bus.coordinates}><span className="narrow">{format.coordinates(location.lat, location.lng)}</span></Row>
    </dl>
  );
}
