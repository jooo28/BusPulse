import { metresAlong, routeProgress } from './route-geometry.js';

/** Status is always derived from the age of the last fix, never stored. */
export function trackingStatus(row, config, now = Date.now()) {
  if (!row.last_recorded_at) return 'waiting';
  const ageSeconds = (now - row.last_recorded_at.getTime()) / 1000;
  if (ageSeconds <= config.ONLINE_SECONDS) return 'online';
  return ageSeconds <= config.OFFLINE_SECONDS ? 'stale' : 'offline';
}

const presentLocation = (row) =>
  row.last_recorded_at && {
    lat: row.last_lat,
    lng: row.last_lng,
    speedKmh: row.last_speed_kmh,
    heading: row.last_heading,
    accuracyM: row.last_accuracy_m,
    recordedAt: row.last_recorded_at.toISOString(),
  };

/** Only for a recent fix: an old one says nothing about the next stop. */
function presentProgress(row, status) {
  if (!row.route_id || (status !== 'online' && status !== 'stale')) return null;
  const along = metresAlong(row.route_path, { lat: row.last_lat, lng: row.last_lng, accuracyM: row.last_accuracy_m });
  return routeProgress(row.route_stops, along, row.route_direction);
}

export function presentBus(row, config) {
  const status = trackingStatus(row, config);
  return {
    id: row.id,
    name: row.name,
    plate: row.plate,
    route: row.route_id && {
      id: row.route_id,
      name: row.route_name,
      nameBn: row.route_name_bn,
      origin: row.route_origin,
      destination: row.route_destination,
      stops: row.route_stops,
    },
    status,
    location: presentLocation(row),
    progress: presentProgress(row, status),
  };
}

export const presentAdminBus = (row, config) => ({
  ...presentBus(row, config),
  aliases: row.aliases,
  routeId: row.route_id,
  trackingEnabled: row.tracking_enabled,
  deviceKeyHint: row.device_key_hint,
  battery: row.last_battery,
  lastReceivedAt: row.last_received_at?.toISOString() ?? null,
});

export const presentRoute = (row) => ({
  id: row.id,
  name: row.name,
  nameBn: row.name_bn,
  origin: row.origin,
  destination: row.destination,
  stops: row.stops,
  path: row.path,
});

export const presentAdminRoute = (row) => ({ ...presentRoute(row), busCount: row.bus_count });
