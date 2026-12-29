import type {
  Activity, AdminBus, AdminRoute, Bus, BusInput, FleetSnapshot, MapRoute, Monitoring, Overview, RouteInput, TrackPoint,
} from './types';

export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: string[];
  constructor(status: number, code: string, message: string, fields: string[] = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

type Options = { method?: string; body?: unknown; token?: string; signal?: AbortSignal };

async function request<T>(path: string, { method = 'GET', body, token, signal }: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'unreachable', 'The server could not be reached');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const { code = 'unexpected', message = 'The server sent an unexpected answer', details } = data?.error ?? {};
    throw new ApiError(response.status, code, message, details?.map((item: { field: string }) => item.field));
  }
  return data as T;
}

const busPath = (id: string) => `/buses/${encodeURIComponent(id)}`;
const routePath = (id: string) => `/routes/${encodeURIComponent(id)}`;

export const api = {
  streamUrl: `${API_URL}/api/stream`,
  fleet: (signal?: AbortSignal) => request<FleetSnapshot>('/buses', { signal }),
  bus: (id: string, signal?: AbortSignal) => request<Bus>(busPath(id), { signal }),
  history: (id: string, minutes: number, signal?: AbortSignal) =>
    request<{ points: TrackPoint[] }>(`${busPath(id)}/history?minutes=${minutes}`, { signal }),
  place: (id: string, lang: string, signal?: AbortSignal) =>
    request<{ name: string | null }>(`${busPath(id)}/place?lang=${lang}`, { signal }),
  routes: (signal?: AbortSignal) => request<{ routes: MapRoute[] }>('/routes', { signal }),
  activity: (minutes: number, signal?: AbortSignal) => request<Activity>(`/activity?minutes=${minutes}`, { signal }),
  overview: (signal?: AbortSignal) => request<Overview>('/overview', { signal }),
  signIn: (username: string, password: string) =>
    request<{ token: string }>('/admin/login', { method: 'POST', body: { username, password } }),
};

export function createAdminApi(token: string, onSignedOut: () => void) {
  const call = async <T>(path: string, options: Options = {}) => {
    try {
      return await request<T>(`/admin${path}`, { ...options, token });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSignedOut();
      throw error;
    }
  };
  type SavedBus = { bus: AdminBus; deviceKey?: string };
  return {
    signOut: () => call<void>('/logout', { method: 'POST' }),
    buses: (signal?: AbortSignal) => call<{ buses: AdminBus[] }>('/buses', { signal }),
    createBus: (body: BusInput) => call<SavedBus>('/buses', { method: 'POST', body }),
    updateBus: (body: BusInput) => call<SavedBus>(busPath(body.id), { method: 'PUT', body }),
    deleteBus: (id: string) => call<void>(busPath(id), { method: 'DELETE' }),
    replaceKey: (id: string) => call<SavedBus>(`${busPath(id)}/device-key`, { method: 'POST' }),
    routes: (signal?: AbortSignal) => call<{ routes: AdminRoute[] }>('/routes', { signal }),
    createRoute: (body: RouteInput) => call<{ route: AdminRoute }>('/routes', { method: 'POST', body }),
    updateRoute: (body: RouteInput) => call<{ route: AdminRoute }>(routePath(body.id), { method: 'PUT', body }),
    deleteRoute: (id: string) => call<void>(routePath(id), { method: 'DELETE' }),
    monitoring: (signal?: AbortSignal) => call<Monitoring>('/monitoring', { signal }),
  };
}
export type AdminApi = ReturnType<typeof createAdminApi>;
