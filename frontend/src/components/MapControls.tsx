import L from 'leaflet';
import { Crosshair, Minus, Plus, Scan, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSettings } from '../lib/settings';
import type { Bus, MapRoute } from '../lib/types';
import { FOCUS_ZOOM, frameMap } from './map-view';

function Control({ label, Icon, onClick }: { label: string; Icon: LucideIcon; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-md border border-line-strong bg-surface text-ink shadow-lift transition-colors duration-100 hover:bg-sunken"
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

export function MapControls({ map, buses, routes, canLocate }: { map: L.Map; buses: Bus[]; routes: MapRoute[]; canLocate: boolean }) {
  const { t } = useSettings();
  const [me, setMe] = useState<L.LatLngLiteral | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!me) return;
    const marker = L.circleMarker(me, { radius: 8, color: '#fff', weight: 3, fillColor: '#2f49dc', fillOpacity: 1 })
      .bindTooltip(t.map.you, { permanent: true, direction: 'bottom', offset: [0, 8] })
      .addTo(map);
    return () => void marker.remove();
  }, [map, me, t]);

  const locate = () => {
    setHasFailed(false);
    if (!('geolocation' in navigator)) return setHasFailed(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position = { lat: coords.latitude, lng: coords.longitude };
        setMe(position);
        map.setView(position, FOCUS_ZOOM);
      },
      () => setHasFailed(true),
      { timeout: 10_000 },
    );
  };

  return (
    <>
      <div className="absolute top-3 right-3 z-[1000] flex gap-1.5 md:top-auto md:bottom-7 md:flex-col">
        <Control label={t.map.zoomIn} Icon={Plus} onClick={() => map.zoomIn()} />
        <Control label={t.map.zoomOut} Icon={Minus} onClick={() => map.zoomOut()} />
        <Control label={t.map.fit} Icon={Scan} onClick={() => frameMap(map, buses, routes)} />
        {canLocate && <Control label={t.map.me} Icon={Crosshair} onClick={locate} />}
      </div>
      {hasFailed && (
        <p role="alert" className="absolute inset-x-3 top-17 z-[1000] border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm font-semibold text-danger shadow-lift md:top-3 md:right-auto">
          {t.map.meFailed}
        </p>
      )}
    </>
  );
}
