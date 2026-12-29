import type { Bus, BusProgress, BusRoute, Stop } from './types';

/** Where a bus is along its route, worked out only from its GPS fix and the route's stops. */
export type RoutePosition =
  | { kind: 'at'; index: number; stop: Stop }
  | { kind: 'between'; index: number; from: Stop; to: Stop };

const METRES_PER_DEGREE = 111_320;
const AT_STOP_METRES = 700;
/** Roads bend away from the straight line between stops; farther than this, say nothing. */
const ON_ROUTE_METRES = 3000;

type Point = { x: number; y: number };

export const isLocated = (stop: Stop): stop is Stop & { lat: number; lng: number } => stop.lat !== null && stop.lng !== null;

/** True when the server knows the road, and so measures progress along it. */
export const hasRoad = (route: BusRoute) => route.stops.some((stop) => stop.pathMetres !== null);

export const roadMetres = (route: BusRoute) => route.stops.findLast((stop) => stop.pathMetres !== null)?.pathMetres ?? null;

function positionOnRoad(progress: BusProgress | null, { stops }: BusRoute): RoutePosition | null {
  if (!progress) return null;
  const at = stops.findIndex((stop) => stop.id === progress.atStopId);
  const stop = stops[at];
  if (stop) return { kind: 'at', index: at, stop };
  const index = stops.findIndex((item) => item.id === progress.previousStopId);
  const from = stops[index];
  const to = stops.slice(index + 1).find((item) => item.pathMetres !== null);
  return from && to ? { kind: 'between', index, from, to } : null;
}

/** Distance from the origin (the bus) to the segment a–b. */
function distanceToSegment(a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / lengthSquared));
  return Math.hypot(a.x + along * dx, a.y + along * dy);
}

export function routePosition(bus: Pick<Bus, 'location' | 'route' | 'progress'>): RoutePosition | null {
  const { location, route } = bus;
  if (!location || !route) return null;
  if (hasRoad(route)) return positionOnRoad(bus.progress, route);

  const metresPerLng = METRES_PER_DEGREE * Math.cos((location.lat * Math.PI) / 180);
  const located = route.stops.flatMap((stop, index) =>
    isLocated(stop)
      ? [{ stop, index, x: (stop.lng - location.lng) * metresPerLng, y: (stop.lat - location.lat) * METRES_PER_DEGREE }]
      : [],
  );

  const nearest = located.reduce<(typeof located)[number] | null>(
    (best, item) => (!best || Math.hypot(item.x, item.y) < Math.hypot(best.x, best.y) ? item : best),
    null,
  );
  if (!nearest) return null;
  if (Math.hypot(nearest.x, nearest.y) <= AT_STOP_METRES) return { kind: 'at', index: nearest.index, stop: nearest.stop };

  let closest: RoutePosition | null = null;
  let closestDistance = ON_ROUTE_METRES;
  located.forEach((from, position) => {
    const to = located[position + 1];
    if (!to) return;
    const distance = distanceToSegment(from, to);
    if (distance >= closestDistance) return;
    closestDistance = distance;
    closest = { kind: 'between', index: from.index, from: from.stop, to: to.stop };
  });
  return closest;
}

export type StopAhead = { stop: Stop; metres: number };

/** What lies ahead. Null parts are unknown and must be shown as unknown. */
export function stopsAhead({ progress, route }: Pick<Bus, 'progress' | 'route'>) {
  const find = (target: BusProgress['nextStop']): StopAhead | null => {
    const stop = target && route?.stops.find((item) => item.id === target.id);
    return stop ? { stop, metres: target.metres } : null;
  };
  const next = find(progress?.nextStop ?? null);
  const destination = find(progress?.destination ?? null);
  return { next, destination, hasArrived: destination !== null && next === null };
}
