export type TrackingStatus = 'online' | 'stale' | 'offline' | 'waiting';

export type StopPlace = { name: string; nameBn: string | null; lat: number | null; lng: number | null };
/** pathMetres is the road distance from the start of the route, when the road is known. */
export type Stop = StopPlace & { id: number; pathMetres: number | null };

export type BusRoute = {
  id: string;
  name: string;
  nameBn: string | null;
  origin: string;
  destination: string;
  stops: Stop[];
};

/** A route with its road geometry as [lat, lng] points; null when the road is not known. */
export type MapRoute = BusRoute & { path: [number, number][] | null };

type StopDistance = { id: number; metres: number };
/** Worked out by the server from recent GPS fixes. Null parts are unknown. */
export type BusProgress = {
  /** Road metres from the start of the route. */
  metres: number;
  atStopId: number | null;
  previousStopId: number;
  direction: 'outbound' | 'return' | null;
  nextStop: StopDistance | null;
  destination: StopDistance | null;
};

export type BusLocation = {
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
};

export type Bus = {
  id: string;
  name: string;
  plate: string | null;
  route: BusRoute | null;
  status: TrackingStatus;
  location: BusLocation | null;
  progress: BusProgress | null;
};

export type FleetSnapshot = {
  serverTime: string;
  onlineSeconds: number;
  offlineSeconds: number;
  /** Changes when any route changes. */
  routesVersion: string;
  buses: Bus[];
};

export type TrackPoint = { lat: number; lng: number; speedKmh: number | null; recordedAt: string };

/** For each bus, the minutes in which it was heard from. Age 0 is the minute that ends at `endsAt`. */
export type Activity = {
  endsAt: string;
  minutes: number;
  buses: Record<string, { age: number; updates: number; speedKmh: number | null }[]>;
};

export type Overview = {
  counts: Record<TrackingStatus | 'total', number>;
  updatesLast24h: number;
  recent: (TrackPoint & { busId: string; busName: string })[];
};

export type AdminBus = Bus & {
  aliases: string[];
  routeId: string | null;
  trackingEnabled: boolean;
  deviceKeyHint: string;
  battery: number | null;
  lastReceivedAt: string | null;
};

export type AdminRoute = MapRoute & { busCount: number };

export type BusInput = Pick<AdminBus, 'id' | 'name' | 'plate' | 'aliases' | 'routeId' | 'trackingEnabled'>;
export type RouteInput = Omit<BusRoute, 'stops'> & { stops: (StopPlace & { id: number | null })[] };

export type Monitoring = {
  uptimeSeconds: number;
  database: { kind: string; latencyMs: number };
  liveViewers: number;
  gpsAccepted: number;
  gpsRejected: number;
  yourIp: string;
  messenger: { canVerifyWebhook: boolean; canReply: boolean; checksSignatures: boolean };
};
