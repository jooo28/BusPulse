import { createContext, use, useCallback, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { api } from './api';
import { fleetReducer, initialFleet, statusAt, type FleetState } from './fleet-state';
import type { Bus, FleetSnapshot, MapRoute } from './types';

const POLL_MS = 15_000;
const RESYNC_MS = 60_000;
const REOPEN_MS = 30_000;
const TICK_MS = 5_000;

/** `routes` is null until they have been fetched. */
type Fleet = FleetState & { routes: MapRoute[] | null; now: number; refresh: () => void };
/** Road geometry is large and rarely changes, so it is fetched only when its version does. */
function useRoutes(version: string | null) {
  const [routes, setRoutes] = useState<MapRoute[] | null>(null);
  useEffect(() => {
    if (version === null) return;
    const controller = new AbortController();
    let retryTimer: number | undefined;
    const load = () => {
      api.routes(controller.signal).then(
        (answer) => setRoutes(answer.routes),
        () => {
          if (!controller.signal.aborted) retryTimer = window.setTimeout(load, POLL_MS);
        },
      );
    };
    load();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [version]);
  return routes;
}

const FleetContext = createContext<Fleet | null>(null);

/** Live updates over Server-Sent Events, with polling while the stream is down. */
export function FleetProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(fleetReducer, initialFleet);
  const routes = useRoutes(state.routesVersion);
  const [deviceNow, setDeviceNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    try {
      const snapshot = await api.fleet();
      dispatch({ type: 'snapshot', snapshot, receivedAt: Date.now() });
      setDeviceNow(Date.now());
      return true;
    } catch {
      dispatch({ type: 'failed' });
      return false;
    }
  }, []);

  useEffect(() => {
    let source: EventSource | undefined;
    let isStreaming = false;
    let lastSync = 0;
    let reopenTimer: number | undefined;

    const sync = async () => {
      lastSync = Date.now();
      if ((await refresh()) && !isStreaming) dispatch({ type: 'connection', connection: 'polling' });
    };
    const open = () => {
      source = new EventSource(api.streamUrl);
      source.addEventListener('snapshot', (event) => {
        isStreaming = true;
        lastSync = Date.now();
        dispatch({ type: 'snapshot', snapshot: JSON.parse(event.data) as FleetSnapshot, receivedAt: Date.now() });
        dispatch({ type: 'connection', connection: 'live' });
      });
      source.addEventListener('update', (event) => {
        dispatch({ type: 'update', bus: JSON.parse(event.data) as Bus });
        setDeviceNow(Date.now());
      });
      source.addEventListener('remove', (event) => {
        dispatch({ type: 'remove', id: (JSON.parse(event.data) as { id: string }).id });
      });
      source.addEventListener('error', () => {
        if (isStreaming) void sync();
        isStreaming = false;
        // The browser reconnects by itself unless the server refused the stream.
        if (source?.readyState === EventSource.CLOSED) {
          source.close();
          clearTimeout(reopenTimer);
          reopenTimer = window.setTimeout(open, REOPEN_MS);
        }
      });
    };

    const tick = () => {
      if (document.hidden) return;
      setDeviceNow(Date.now());
      if (Date.now() - lastSync >= (isStreaming ? RESYNC_MS : POLL_MS)) void sync();
    };

    void sync();
    open();
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      clearTimeout(reopenTimer);
      document.removeEventListener('visibilitychange', tick);
      source?.close();
    };
  }, [refresh]);

  const value = useMemo(() => {
    const now = deviceNow + state.clockOffset;
    const buses = state.buses.map((bus) => ({ ...bus, status: statusAt(bus, now, state) }));
    return { ...state, buses, routes, now, refresh: () => void refresh() };
  }, [state, routes, deviceNow, refresh]);

  return <FleetContext value={value}>{children}</FleetContext>;
}

export function useFleet() {
  const fleet = use(FleetContext);
  if (!fleet) throw new Error('useFleet needs a FleetProvider');
  return fleet;
}

/** One bus's route with its road, or every route when no bus is given. Null while loading. */
export function useRoutesOf(bus: Bus | undefined) {
  const { routes } = useFleet();
  const routeId = bus && (bus.route?.id ?? null);
  return useMemo(() => (routeId === undefined ? routes : (routes?.filter((route) => route.id === routeId) ?? null)), [routes, routeId]);
}
