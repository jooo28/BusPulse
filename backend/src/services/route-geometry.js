const EARTH_RADIUS_M = 6_371_000;
const RADIANS = Math.PI / 180;
/** GPS noise plus the width of a divided highway and its service roads. */
const ON_PATH_METRES = 150;
const MAX_ACCURACY_ALLOWANCE = 150;
const AT_STOP_METRES = 250;
/** Movement needed before a direction is believed; more than GPS noise at a stop. */
const DIRECTION_METRES = 300;
const TRIP_GAP_MS = 30 * 60_000;

const metresBetween = ([latA, lngA], [latB, lngB]) => {
  const x = (lngB - lngA) * RADIANS * Math.cos(((latA + latB) / 2) * RADIANS);
  const y = (latB - latA) * RADIANS;
  return Math.hypot(x, y) * EARTH_RADIUS_M;
};

export const pathLength = (path) =>
  path.reduce((total, point, index) => (index === 0 ? 0 : total + metresBetween(path[index - 1], point)), 0);

/** Nearest point of the path to a position: how far along it, and how far away. */
function projectOnPath(path, position) {
  let nearest = { along: 0, distance: Infinity };
  let travelled = 0;
  for (let index = 1; index < path.length; index += 1) {
    const start = path[index - 1];
    const end = path[index];
    const length = metresBetween(start, end);
    const scale = Math.cos(position[0] * RADIANS);
    const dx = (end[1] - start[1]) * scale;
    const dy = end[0] - start[0];
    const lengthSquared = dx * dx + dy * dy;
    const offset = ((position[1] - start[1]) * scale * dx + (position[0] - start[0]) * dy) / (lengthSquared || 1);
    const share = Math.min(1, Math.max(0, offset));
    const distance = metresBetween([start[0] + share * dy, start[1] + share * (end[1] - start[1])], position);
    if (distance < nearest.distance) nearest = { along: travelled + share * length, distance };
    travelled += length;
  }
  return nearest;
}

/** Metres along the route, or null when the fix is not on its road. */
export function metresAlong(path, { lat, lng, accuracyM }) {
  if (!path) return null;
  const { along, distance } = projectOnPath(path, [lat, lng]);
  return distance <= ON_PATH_METRES + Math.min(accuracyM ?? 0, MAX_ACCURACY_ALLOWANCE) ? along : null;
}

/**
 * Buses run both ways on one route, so direction comes only from real movement.
 * The anchor is the furthest point reached; a turn needs clear travel back from it.
 */
export function trackDirection({ direction, anchor }, along, gapMs) {
  if (along === null) return { direction, anchor };
  if (anchor === null || gapMs > TRIP_GAP_MS) return { direction: null, anchor: along };
  const moved = along - anchor;
  const heading = Math.sign(moved);
  if (heading !== 0 && (heading === direction || Math.abs(moved) >= DIRECTION_METRES)) {
    return { direction: heading, anchor: along };
  }
  return { direction, anchor };
}

const measured = (stop, along) => ({ id: stop.id, metres: Math.round(Math.abs(stop.pathMetres - along)) });

/** Where the bus is among its stops. Null when that cannot be said reliably. */
export function routeProgress(stops, along, direction) {
  const placed = stops.filter((stop) => stop.pathMetres !== null);
  if (along === null || placed.length < 2) return null;
  const nearest = placed.reduce((best, stop) =>
    Math.abs(stop.pathMetres - along) < Math.abs(best.pathMetres - along) ? stop : best);
  const atStop = Math.abs(nearest.pathMetres - along) <= AT_STOP_METRES ? nearest : null;
  const isAhead = (stop) => stop !== atStop && (stop.pathMetres - along) * direction > 0;
  const ordered = direction === -1 ? [...placed].reverse() : placed;
  const next = direction ? ordered.find(isAhead) : null;
  return {
    metres: Math.round(along),
    atStopId: atStop?.id ?? null,
    previousStopId: placed.findLast((stop) => stop.pathMetres <= along)?.id ?? placed[0].id,
    direction: { 1: 'outbound', '-1': 'return' }[direction] ?? null,
    nextStop: next ? measured(next, along) : null,
    destination: direction ? measured(ordered.at(-1), along) : null,
  };
}
