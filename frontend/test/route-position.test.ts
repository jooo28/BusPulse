import { describe, expect, it } from 'vitest';
import { routePosition, stopsAhead } from '../src/lib/route-position';
import type { Bus, BusProgress, Stop } from '../src/lib/types';

let nextId = 0;
const stop = (name: string, lat: number | null = null, lng: number | null = null, pathMetres: number | null = null): Stop => ({
  id: (nextId += 1), name, nameBn: null, lat, lng, pathMetres,
});
const STOPS = [stop('A', 23.46, 91.18), stop('B', 23.47, 91.1), stop('C', 23.48, 91.0)];

const at = (lat: number, lng: number, stops = STOPS): Pick<Bus, 'location' | 'route' | 'progress'> => ({
  progress: null,
  location: { lat, lng, speedKmh: null, heading: null, accuracyM: null, recordedAt: '2026-01-01T12:00:00Z' },
  route: { id: 'r', name: 'R', nameBn: null, origin: 'A', destination: 'C', stops },
});

describe('routePosition', () => {
  it('names the stop when the bus is at one', () => {
    expect(routePosition(at(23.4603, 91.1795))).toMatchObject({ kind: 'at', index: 0, stop: { name: 'A' } });
  });
  it('names the stops on each side when the bus is between them', () => {
    expect(routePosition(at(23.476, 91.05))).toMatchObject({ kind: 'between', index: 1, from: { name: 'B' }, to: { name: 'C' } });
  });
  it('says nothing when the bus is away from the route', () => {
    expect(routePosition(at(23.6, 91.1))).toBeNull();
    expect(routePosition(at(23.46, 91.3))).toBeNull();
  });
  it('needs a location, a route and mapped stops', () => {
    expect(routePosition({ ...at(23.46, 91.18), location: null })).toBeNull();
    expect(routePosition({ ...at(23.46, 91.18), route: null })).toBeNull();
    expect(routePosition(at(23.46, 91.18, [stop('A'), stop('B')]))).toBeNull();
    expect(routePosition(at(23.47, 91.14, [stop('A', 23.46, 91.18)]))).toBeNull();
  });
  it('skips stops without coordinates but keeps the index of the real one', () => {
    const [a, b] = STOPS as [Stop, Stop];
    expect(routePosition(at(23.465, 91.14, [stop('X'), a, stop('Y'), b]))).toMatchObject({ kind: 'between', index: 1, from: { name: 'A' }, to: { name: 'B' } });
  });
});

describe('a route whose road is known', () => {
  const [a, x, b, c] = [stop('A', 23.46, 91.18, 0), stop('X'), stop('B', 23.47, 91.1, 9000), stop('C', 23.48, 91.0, 21_000)];
  const stops = [a, x, b, c] as Stop[];
  const onRoad = (progress: BusProgress | null) => ({ ...at(23.46, 91.18, stops), progress });
  const moving: BusProgress = {
    metres: 5000, atStopId: null, previousStopId: a!.id, direction: 'outbound', nextStop: { id: b!.id, metres: 4000 }, destination: { id: c!.id, metres: 16_000 },
  };

  it('uses the progress measured by the server, not straight-line distance', () => {
    expect(routePosition(onRoad(moving))).toMatchObject({ kind: 'between', index: 0, from: { name: 'A' }, to: { name: 'B' } });
    expect(routePosition(onRoad({ ...moving, atStopId: b!.id }))).toMatchObject({ kind: 'at', index: 2 });
    expect(routePosition(onRoad(null))).toBeNull();
  });
  it('gives the next stop and distance left, and leaves the unknown unknown', () => {
    expect(stopsAhead(onRoad(moving))).toMatchObject({ next: { stop: { name: 'B' }, metres: 4000 }, destination: { stop: { name: 'C' } }, hasArrived: false });
    expect(stopsAhead(onRoad({ ...moving, direction: null, nextStop: null, destination: null }))).toEqual({ next: null, destination: null, hasArrived: false });
    expect(stopsAhead(onRoad({ ...moving, nextStop: null, destination: { id: c!.id, metres: 20 } })).hasArrived).toBe(true);
  });
});
