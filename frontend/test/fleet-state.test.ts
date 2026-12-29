import { describe, expect, it } from 'vitest';
import { fleetReducer, initialFleet, matchesSearch, statusAt } from '../src/lib/fleet-state';
import { createFormatter } from '../src/lib/format';
import { gpsLoggerUrl } from '../src/lib/gpslogger';
import { messages } from '../src/lib/i18n';
import type { Bus } from '../src/lib/types';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const limits = { onlineSeconds: 120, offlineSeconds: 600 };

const makeBus = (id: string, secondsAgo: number | null, extra: Partial<Bus> = {}): Bus => ({
  id,
  name: `Bus ${id}`,
  plate: null,
  route: null,
  status: 'waiting',
  progress: null,
  location:
    secondsAgo === null
      ? null
      : { lat: 23, lng: 91, speedKmh: 10, heading: null, accuracyM: null, recordedAt: new Date(NOW - secondsAgo * 1000).toISOString() },
  ...extra,
});

describe('statusAt', () => {
  it('ages a location without any new message', () => {
    expect([null, 0, 120, 121, 600, 601].map((age) => statusAt(makeBus('a', age), NOW, limits))).toEqual([
      'waiting', 'online', 'online', 'stale', 'stale', 'offline',
    ]);
  });
});

describe('fleetReducer', () => {
  const snapshot = {
    serverTime: new Date(NOW + 5000).toISOString(), onlineSeconds: 60, offlineSeconds: 300, routesVersion: '1-0', buses: [makeBus('b', 0), makeBus('a', 0)],
  };
  const ready = fleetReducer(initialFleet, { type: 'snapshot', snapshot, receivedAt: NOW });

  it('takes limits and clock difference from the server', () => {
    expect(ready).toMatchObject({ phase: 'ready', clockOffset: 5000, onlineSeconds: 60 });
    expect(ready.buses.map((bus) => bus.id)).toEqual(['a', 'b']);
  });

  it('applies updates, additions and removals', () => {
    const moved = fleetReducer(ready, { type: 'update', bus: makeBus('a', 0, { name: 'Bus z' }) });
    expect(moved.buses.map((bus) => bus.name)).toEqual(['Bus b', 'Bus z']);
    const added = fleetReducer(moved, { type: 'update', bus: makeBus('c', 0) });
    expect(added.buses).toHaveLength(3);
    expect(fleetReducer(added, { type: 'remove', id: 'a' }).buses.map((bus) => bus.id)).toEqual(['b', 'c']);
  });

  it('keeps known buses on screen when the connection drops', () => {
    expect(fleetReducer(ready, { type: 'failed' })).toMatchObject({ phase: 'ready', connection: 'offline' });
    expect(fleetReducer(initialFleet, { type: 'failed' }).phase).toBe('error');
  });
});

describe('matchesSearch', () => {
  const route = {
    id: 'r', name: 'R', nameBn: null, origin: 'Narsingdi', destination: 'Dhaka', stops: [{ name: 'Madhabdi', nameBn: 'মাধবদী', lat: null, lng: null, id: 1, pathMetres: null }],
  };
  it('searches name, plate, route and stops', () => {
    const bus = makeBus('1', null, { plate: 'নরসিংদী-ব ১১', route });
    for (const query of ['bus 1', 'নরসিংদী', ' DHAKA ', 'মাধবদী', '']) expect(matchesSearch(bus, query)).toBe(true);
    expect(matchesSearch(bus, 'Sylhet')).toBe(false);
  });
});

describe('formatting', () => {
  const en = createFormatter('en', messages.en);
  const bn = createFormatter('bn', messages.bn);
  it('describes ages in both languages', () => {
    const at = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();
    expect(en.ago(at(5), NOW)).toBe('just now');
    expect(en.ago(at(-30), NOW)).toBe('just now');
    expect(en.ago(at(150), NOW)).toBe('2 minutes ago');
    expect(bn.ago(at(30), NOW)).toBe('৩০ সেকেন্ড আগে');
    expect(bn.ago(at(150), NOW)).toContain('২');
  });
  it('uses Bangladesh time and local digits', () => {
    expect(en.clock('2026-01-01T12:00:00Z')).toMatch(/^6:00:00\sPM$/);
    expect(bn.clock('2026-01-01T12:00:00Z')).toBe('সন্ধ্যা ৬:০০:০০');
    expect(bn.speed(36)).toBe('৩৬ কিমি/ঘণ্টা');
  });
});

describe('gpsLoggerUrl', () => {
  it('leaves GPSLogger placeholders untouched', () => {
    const url = gpsLoggerUrl('https://api.example.com', 'bus-1', 'bt_key');
    expect(url).toMatch(/^https:\/\/api\.example\.com\/gps\?lat=%LAT&lng=%LON&speed=%SPD&/);
    expect(url).toMatch(/&bus=bus-1&key=bt_key$/);
  });
});
