import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FleetGate } from '../src/components/fleet-ui';
import { FleetProvider, useFleet } from '../src/lib/fleet';
import { SettingsProvider, useSettings } from '../src/lib/settings';
import type { Bus } from '../src/lib/types';

class FakeEventSource extends EventTarget {
  static CLOSED = 2;
  static last: FakeEventSource;
  readyState = 1;
  constructor() {
    super();
    FakeEventSource.last = this;
  }
  close() {
    this.readyState = 2;
  }
  emit(type: string, data: unknown) {
    act(() => void this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) })));
  }
}

const bus = (lat: number): Bus => ({
  id: 'one', name: 'Bus Narsingdi', plate: null, route: null, status: 'online', progress: null,
  location: { lat, lng: 91, speedKmh: 30, heading: null, accuracyM: null, recordedAt: new Date().toISOString() },
});
const snapshot = (buses: Bus[]) => ({ serverTime: new Date().toISOString(), onlineSeconds: 120, offlineSeconds: 600, routesVersion: '1-0', buses });

function Probe() {
  const { buses, connection } = useFleet();
  const { t, toggleLanguage } = useSettings();
  return (
    <>
      <p>{connection}</p>
      <button onClick={toggleLanguage}>language</button>
      <FleetGate>{buses.map((item) => <p key={item.id}>{`${item.name} ${item.location?.lat} ${t.status[item.status]}`}</p>)}</FleetGate>
    </>
  );
}
const show = () =>
  render(<SettingsProvider><MemoryRouter><FleetProvider><Probe /></FleetProvider></MemoryRouter></SettingsProvider>);

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('EventSource', FakeEventSource);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows live updates without reloading, and translates them', async () => {
  vi.stubGlobal('fetch', async () => Response.json(snapshot([bus(23.1)])));
  show();
  await screen.findByText('Bus Narsingdi 23.1 Live');
  FakeEventSource.last.emit('snapshot', snapshot([bus(23.2)]));
  FakeEventSource.last.emit('update', bus(23.3));
  expect(screen.getByText('Bus Narsingdi 23.3 Live')).toBeTruthy();
  expect(screen.getByText('live')).toBeTruthy();
  await userEvent.click(screen.getByText('language'));
  expect(screen.getByText('Bus Narsingdi 23.3 লাইভ')).toBeTruthy();
  expect(document.documentElement.lang).toBe('bn');
});

it('falls back to polling when the stream drops', async () => {
  vi.stubGlobal('fetch', async () => Response.json(snapshot([bus(23.1)])));
  show();
  FakeEventSource.last.emit('snapshot', snapshot([bus(23.1)]));
  act(() => void FakeEventSource.last.dispatchEvent(new Event('error')));
  await waitFor(() => expect(screen.getByText('polling')).toBeTruthy());
});

it('explains a failed first load and recovers on retry', async () => {
  let isUp = false;
  vi.stubGlobal('fetch', async () => {
    if (!isUp) throw new TypeError('offline');
    return Response.json(snapshot([]));
  });
  show();
  await screen.findByText('Bus locations could not be loaded');
  isUp = true;
  await userEvent.click(screen.getByText('Try again'));
  await screen.findByText('No buses registered yet');
});

it('fetches road geometry once, and again only when a route changes', async () => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return Response.json(url.endsWith('/routes') ? { routes: [] } : snapshot([bus(23.1)]));
  });
  const count = () => asked.filter((url) => url.endsWith('/routes')).length;
  show();
  await waitFor(() => expect(count()).toBe(1));
  FakeEventSource.last.emit('snapshot', snapshot([bus(23.2)]));
  FakeEventSource.last.emit('update', bus(23.3));
  expect(count()).toBe(1);
  FakeEventSource.last.emit('snapshot', { ...snapshot([bus(23.2)]), routesVersion: '1-9' });
  await waitFor(() => expect(count()).toBe(2));
});
