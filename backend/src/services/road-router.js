import { pathLength } from './route-geometry.js';

const TIMEOUT_MS = 10_000;
/** A stop farther than this from any road has wrong coordinates. */
const MAX_SNAP_METRES = 300;
const PRECISION = 1e5;

const round = (value) => Math.round(value * PRECISION) / PRECISION;
const isLocated = (stop) => stop.lat !== null;

/** Joins the steps of one leg, dropping the point each step shares with the last. */
const legPoints = (leg) =>
  leg.steps
    .flatMap((step) => step.geometry.coordinates)
    .map(([lng, lat]) => [round(lat), round(lng)])
    .filter((point, index, all) => index === 0 || point[0] !== all[index - 1][0] || point[1] !== all[index - 1][1]);

/** Turns an OSRM answer into one path and each stop's distance along it. */
export function readRoad(answer, stops) {
  const farthest = Math.max(...answer.waypoints.map((waypoint) => waypoint.distance));
  if (farthest > MAX_SNAP_METRES) throw new Error(`A stop is ${Math.round(farthest)} m from the nearest road`);
  const path = [];
  const metres = [0];
  for (const leg of answer.routes[0].legs) {
    const points = legPoints(leg);
    path.push(...(path.length === 0 ? points : points.slice(1)));
    metres.push(pathLength(path));
  }
  let located = 0;
  return { path, stopMetres: stops.map((stop) => (isLocated(stop) ? metres[located++] : null)) };
}

/** Follows real roads through the stops, in their order, using OSRM. */
export function createRoadRouter({ config, logger }) {
  return {
    /** Returns null when the road is unknown; callers must not draw a guess. */
    async findRoad(stops) {
      const located = stops.filter(isLocated);
      if (located.length < 2) return null;
      const points = located.map(({ lat, lng }) => `${lng},${lat}`).join(';');
      try {
        const response = await fetch(
          `${config.ROUTING_URL}/route/v1/driving/${points}?steps=true&geometries=geojson&overview=false&continue_straight=false`,
          { headers: { 'User-Agent': config.NOMINATIM_USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) },
        );
        if (!response.ok) throw new Error(`Routing server answered ${response.status}`);
        return readRoad(await response.json(), stops);
      } catch (error) {
        logger.warn({ err: error }, 'road path lookup failed');
        return null;
      }
    },
  };
}
