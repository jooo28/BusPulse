import type { Bus, FleetSnapshot, TrackingStatus } from './types';

export type Connection = 'live' | 'polling' | 'offline';

export type FleetState = {
  phase: 'loading' | 'ready' | 'error';
  connection: Connection;
  buses: Bus[];
  onlineSeconds: number;
  offlineSeconds: number;
  /** Server clock minus this device's clock, so ages are right on a wrong clock. */
  clockOffset: number;
  routesVersion: string | null;
};

export type FleetAction =
  | { type: 'snapshot'; snapshot: FleetSnapshot; receivedAt: number }
  | { type: 'update'; bus: Bus }
  | { type: 'remove'; id: string }
  | { type: 'connection'; connection: Connection }
  | { type: 'failed' };

export const initialFleet: FleetState = {
  phase: 'loading',
  connection: 'polling',
  buses: [],
  onlineSeconds: 120,
  offlineSeconds: 600,
  clockOffset: 0,
  routesVersion: null,
};

const byName = (a: Bus, b: Bus) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

export function fleetReducer(state: FleetState, action: FleetAction): FleetState {
  switch (action.type) {
    case 'snapshot': {
      const { snapshot, receivedAt } = action;
      return {
        ...state,
        phase: 'ready',
        buses: [...snapshot.buses].sort(byName),
        onlineSeconds: snapshot.onlineSeconds,
        offlineSeconds: snapshot.offlineSeconds,
        clockOffset: Date.parse(snapshot.serverTime) - receivedAt,
        routesVersion: snapshot.routesVersion,
      };
    }
    case 'update':
      return { ...state, buses: [...state.buses.filter((bus) => bus.id !== action.bus.id), action.bus].sort(byName) };
    case 'remove':
      return { ...state, buses: state.buses.filter((bus) => bus.id !== action.id) };
    case 'connection':
      return { ...state, connection: action.connection };
    case 'failed':
      return { ...state, connection: 'offline', phase: state.phase === 'loading' ? 'error' : state.phase };
  }
}

/** A bus goes stale because time passes, not because a message arrives. */
export function statusAt(
  bus: Pick<Bus, 'location'>,
  now: number,
  limits: Pick<FleetState, 'onlineSeconds' | 'offlineSeconds'>,
): TrackingStatus {
  if (!bus.location) return 'waiting';
  const age = (now - Date.parse(bus.location.recordedAt)) / 1000;
  if (age <= limits.onlineSeconds) return 'online';
  return age <= limits.offlineSeconds ? 'stale' : 'offline';
}

export function matchesSearch(bus: Bus, query: string) {
  const { route } = bus;
  const text = [
    bus.name, bus.plate, route?.name, route?.nameBn, route?.origin, route?.destination,
    ...(route?.stops.flatMap((stop) => [stop.name, stop.nameBn]) ?? []),
  ].join(' ');
  return text.normalize('NFC').toLowerCase().includes(query.normalize('NFC').trim().toLowerCase());
}
