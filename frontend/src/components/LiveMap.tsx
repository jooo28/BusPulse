import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../lib/settings';
import type { Bus, MapRoute, TrackPoint } from '../lib/types';
import { MapControls } from './MapControls';
import { drawRoutes } from './map-route';
import { FOCUS_ZOOM, frameMap } from './map-view';
import { createBusIcon, showUpdateReceived, updateBusIcon } from './map-markers';
import { MapNotice, type TileState } from './MapNotice';

const TILE_URL = import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  import.meta.env.VITE_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const BANGLADESH: L.LatLngBoundsLiteral = [[20.6, 88.0], [26.6, 92.7]];
const GLIDE_MS = 1200;
const MAX_GLIDE_METRES = 3000;
const CROWDED_BUSES = 12;
const CROWDED_BELOW_ZOOM = 11;

type Props = {
  buses: Bus[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Keep the selected bus on screen as it moves. */
  follow?: boolean;
  trail?: TrackPoint[];
  /** Routes to draw; null while they load, so the first view can include them. */
  routes: MapRoute[] | null;
  /** Preview maps let the page scroll instead of zooming. */
  isPreview?: boolean;
  className?: string;
};

type MarkerEntry = { marker: L.Marker; recordedAt: string; stopGlide?: () => void };

const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves a marker between two real fixes; it never guesses ahead of the last one. */
function glide(marker: L.Marker, target: L.LatLng) {
  const start = marker.getLatLng();
  const distance = start.distanceTo(target);
  if (distance < 1 || distance > MAX_GLIDE_METRES || document.hidden || prefersReducedMotion()) {
    marker.setLatLng(target);
    return undefined;
  }
  const startedAt = performance.now();
  let frame = 0;
  const step = (now: number) => {
    const progress = Math.min(1, Math.max(0, now - startedAt) / GLIDE_MS);
    marker.setLatLng([
      start.lat + (target.lat - start.lat) * progress,
      start.lng + (target.lng - start.lng) * progress,
    ]);
    if (progress < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

export default function LiveMap(props: Props) {
  const { buses, selectedId = null, onSelect, follow = true, trail, routes, isPreview = false, className = '' } = props;
  const { t, lang, theme } = useSettings();
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [tiles, setTiles] = useState<L.TileLayer | null>(null);
  const [tileState, setTileState] = useState<TileState>('loading');
  const [zoom, setZoom] = useState(0);
  const markers = useRef(new Map<string, MarkerEntry>());
  const hasFramed = useRef(false);
  const placeLabels = useRef<(() => void) | undefined>(undefined);
  const handleSelect = useRef(onSelect);
  useEffect(() => {
    handleSelect.current = onSelect;
  });

  useEffect(() => {
    if (!container.current) return;
    const known = markers.current;
    const instance = L.map(container.current, {
      zoomControl: false,
      scrollWheelZoom: !isPreview,
      dragging: !(isPreview && L.Browser.mobile),
    });
    instance.attributionControl.setPrefix(false);
    instance.on('zoomend', () => setZoom(instance.getZoom()));
    instance.fitBounds(BANGLADESH);
    if (!isPreview) L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(instance);
    const layer = L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 });
    layer.on('tileload', () => setTileState('ready'));
    // One missing tile is not an outage; only report it while nothing has loaded.
    layer.on('tileerror', () => setTileState((state) => (state === 'ready' ? state : 'failed')));
    layer.addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(container.current);
    setMap(instance);
    setTiles(layer);
    return () => {
      observer.disconnect();
      known.forEach((entry) => entry.stopGlide?.());
      known.clear();
      hasFramed.current = false;
      instance.remove();
    };
  }, [isPreview]);

  useEffect(() => {
    if (!map) return;
    const located = buses.filter((bus) => bus.location);
    const visible = new Set(located.map((bus) => bus.id));
    markers.current.forEach((entry, id) => {
      if (visible.has(id)) return;
      entry.stopGlide?.();
      entry.marker.remove();
      markers.current.delete(id);
    });
    for (const bus of located) {
      const { lat, lng, recordedAt } = bus.location!;
      let entry = markers.current.get(bus.id);
      if (!entry) {
        const marker = L.marker([lat, lng], { icon: createBusIcon(), alt: bus.name, riseOnHover: true }).addTo(map);
        const { id } = bus;
        marker.on('click', () => handleSelect.current?.(id));
        entry = { marker, recordedAt };
        markers.current.set(bus.id, entry);
      } else {
        entry.stopGlide?.();
        entry.stopGlide = glide(entry.marker, L.latLng(lat, lng));
        if (entry.recordedAt !== recordedAt) showUpdateReceived(entry.marker.getElement());
        entry.recordedAt = recordedAt;
      }
      const isSelected = bus.id === selectedId;
      entry.marker.setZIndexOffset(isSelected ? 1000 : 0);
      updateBusIcon(entry.marker.getElement(), bus, isSelected, t.status[bus.status]);
    }
  }, [map, buses, selectedId, t]);

  // Frame everything once; after that the view belongs to the reader.
  const hasSelection = selectedId !== null;
  useEffect(() => {
    if (!map || hasFramed.current || !routes || (routes.length === 0 && !buses.some((bus) => bus.location))) return;
    hasFramed.current = true;
    if (!hasSelection || !buses.some((bus) => bus.location)) frameMap(map, buses, routes, false);
  }, [map, buses, routes, hasSelection]);

  const selected = buses.find((bus) => bus.id === selectedId)?.location;
  const lat = selected?.lat;
  const lng = selected?.lng;
  useEffect(() => {
    if (!map || !selectedId || lat === undefined || lng === undefined) return;
    map.setView([lat, lng], Math.max(map.getZoom(), FOCUS_ZOOM), { animate: !prefersReducedMotion() });
    // Runs when the choice changes; following movement is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selectedId]);
  useEffect(() => {
    if (!map || !follow || !selectedId || lat === undefined || lng === undefined) return;
    const keepInView = () => map.panInside([lat, lng], { paddingTopLeft: [90, 90], paddingBottomRight: [90, 60], animate: !prefersReducedMotion() });
    keepInView();
    map.on('resize', keepInView);
    return () => void map.off('resize', keepInView);
  }, [map, follow, selectedId, lat, lng]);

  useEffect(() => {
    if (!map || !trail || trail.length < 2) return;
    const path = trail.map((point): L.LatLngTuple => [point.lat, point.lng]);
    const color = theme === 'dark' ? '#ffffff' : '#131b38';
    const line = L.polyline(path, { color, weight: 4, dashArray: '1 8', className: 'driven-trail', interactive: false }).addTo(map);
    return () => void line.remove();
  }, [map, trail, theme]);

  useEffect(() => {
    if (!map || !routes) return;
    const drawing = drawRoutes(map, routes, { lang, isDark: theme === 'dark', describe: (kind, name) => `${t.map[kind]}: ${name}` });
    placeLabels.current = drawing.placeLabels;
    return () => {
      placeLabels.current = undefined;
      drawing.remove();
    };
  }, [map, routes, lang, theme, t]);

  // Stop names give way to buses, so they are placed again once a bus has moved.
  useEffect(() => {
    const timer = setTimeout(() => placeLabels.current?.(), GLIDE_MS + 100);
    return () => clearTimeout(timer);
  }, [buses, selectedId]);

  const retryTiles = () => {
    setTileState('loading');
    tiles?.redraw();
  };
  const isCrowded = buses.length > CROWDED_BUSES && zoom < CROWDED_BELOW_ZOOM;

  return (
    <div className={`relative isolate overflow-hidden bg-map ${className}`} data-crowded={isCrowded}>
      <div ref={container} className="absolute inset-0" role="region" aria-label={t.map.label} />
      <MapNotice state={tileState} onRetry={retryTiles} />
      {map && <MapControls map={map} buses={buses} routes={routes ?? []} canLocate={!isPreview} />}
    </div>
  );
}
