import L from 'leaflet';
import { isLocated } from '../lib/route-position';
import type { MapRoute } from '../lib/types';

type StopKind = 'start' | 'stop' | 'end';
type Label = { node: HTMLElement; at: L.LatLng; rank: number };

const ROUTE_PANE = 'route';
const LABEL_GAP = 12;
const BUS_GAP = 22;
const RANK: Record<StopKind, number> = { end: 0, start: 1, stop: 2 };

function stopMarker(at: L.LatLng, kind: StopKind, name: string, description: string) {
  const root = document.createElement('div');
  root.className = 'route-stop';
  root.dataset.kind = kind;
  const label = document.createElement('span');
  label.className = 'route-stop-label';
  label.textContent = name; // Names come from the database: text only, never HTML.
  const shape = document.createElement('span');
  shape.className = 'stop-mark';
  shape.dataset.kind = kind;
  root.append(shape, label);
  const marker = L.marker(at, {
    icon: L.divIcon({ className: '', html: root, iconSize: [0, 0] }),
    interactive: false,
    keyboard: false,
    alt: description,
    zIndexOffset: -1000,
  });
  return { marker, label: { node: label, at, rank: RANK[kind] } };
}

/** Where the buses and their names are now, in the same units as the labels. */
function busBoxes(map: L.Map) {
  const origin = map.getPane('mapPane')!.getBoundingClientRect();
  const parts = map.getPane('markerPane')!.querySelectorAll('.bus-pin-puck, .bus-pin-tag');
  return Array.from(parts, (part) => part.getBoundingClientRect())
    .filter(({ width }) => width > 0)
    .map(({ left, top, right, bottom }) => ({ left: left - origin.left, top: top - origin.top, right: right - origin.left, bottom: bottom - origin.top }));
}

/** Puts each name on a free side of its stop, and hides those that have no room at this zoom. */
function placeLabels(map: L.Map, labels: Label[]) {
  const points = labels.map(({ at }) => map.latLngToLayerPoint(at));
  const taken = [...points.map(({ x, y }) => ({ left: x - 8, top: y - 8, right: x + 8, bottom: y + 8 })), ...busBoxes(map)];
  const order = labels.map((_, index) => index).sort((a, b) => labels[a]!.rank - labels[b]!.rank);
  for (const index of order) {
    const { node } = labels[index]!;
    const { x, y } = points[index]!;
    const { offsetWidth: width, offsetHeight: height } = node;
    const right = [LABEL_GAP, -height / 2] as const;
    const left = [-LABEL_GAP - width, -height / 2] as const;
    const sides = [
      ...(labels[index]!.rank === RANK.start ? [left, right] : [right, left]),
      [-width / 2, LABEL_GAP], [-width / 2, -LABEL_GAP - height],
      // Farther out, for a stop with a bus standing on it.
      [BUS_GAP, -height / 2], [-BUS_GAP - width, -height / 2], [-width / 2, BUS_GAP],
    ] as const;
    const free = sides.find(([dx, dy]) => {
      const box = { left: x + dx, top: y + dy, right: x + dx + width, bottom: y + dy + height };
      const isFree = taken.every((other) => box.left > other.right || box.right < other.left || box.top > other.bottom || box.bottom < other.top);
      if (isFree) taken.push(box);
      return isFree;
    });
    node.style.visibility = free ? 'visible' : 'hidden';
    if (free) node.style.translate = `${free[0]}px ${free[1]}px`;
  }
}

type Options = { lang: string; isDark: boolean; describe: (kind: StopKind, name: string) => string };

/** Draws the road from the routing engine and the stops. Without a road, only the stops. */
export function drawRoutes(map: L.Map, routes: MapRoute[], { lang, isDark, describe }: Options) {
  // Its own pane, so the driven trail is always drawn above the route.
  const pane = map.getPane(ROUTE_PANE) ?? map.createPane(ROUTE_PANE);
  pane.style.zIndex = '390';
  const layer = L.layerGroup().addTo(map);
  const labels: Label[] = [];
  for (const { path, stops } of routes) {
    if (path) {
      L.polyline(path, { color: isDark ? '#0c1126' : '#ffffff', weight: 9, opacity: 0.9, pane: ROUTE_PANE, interactive: false, smoothFactor: 0.6 }).addTo(layer);
      L.polyline(path, { color: isDark ? '#8d9dff' : '#2f49dc', weight: 4, pane: ROUTE_PANE, interactive: false, className: 'route-road', smoothFactor: 0.6 }).addTo(layer);
    }
    stops.forEach((stop, index) => {
      if (!isLocated(stop)) return;
      const kind = index === 0 ? 'start' : index === stops.length - 1 ? 'end' : 'stop';
      const name = (lang === 'bn' && stop.nameBn) || stop.name;
      const { marker, label } = stopMarker(L.latLng(stop.lat, stop.lng), kind, name, describe(kind, name));
      marker.addTo(layer);
      labels.push(label);
    });
  }
  const place = () => placeLabels(map, labels);
  place();
  map.on('zoomend', place);
  void document.fonts?.ready.then(place);
  return {
    placeLabels: place,
    remove: () => {
      map.off('zoomend', place);
      layer.remove();
    },
  };
}
