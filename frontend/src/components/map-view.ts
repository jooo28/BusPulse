import L from 'leaflet';
import { isLocated } from '../lib/route-position';
import type { Bus, MapRoute } from '../lib/types';

export const FOCUS_ZOOM = 14;

export function frameMap(map: L.Map, buses: Bus[], routes: MapRoute[], animate = true) {
  const points: L.LatLngTuple[] = [
    ...buses.flatMap((bus): L.LatLngTuple[] => (bus.location ? [[bus.location.lat, bus.location.lng]] : [])),
    ...routes.flatMap((route): L.LatLngTuple[] => route.path ?? route.stops.filter(isLocated).map((stop) => [stop.lat, stop.lng])),
  ];
  if (points.length === 0) return;
  // More room above, because names stand above their point; and at the sides, for the first and last stop.
  map.fitBounds(L.latLngBounds(points), {
    paddingTopLeft: [68, 96], paddingBottomRight: [112, 44], maxZoom: FOCUS_ZOOM, animate,
  });
}
