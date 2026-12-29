import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Corridor } from '../src/components/Corridor';
import { SignalStrip } from '../src/components/SignalStrip';
import { createFormatter } from '../src/lib/format';
import { messages } from '../src/lib/i18n';
import { SettingsProvider } from '../src/lib/settings';
import type { Bus, BusRoute } from '../src/lib/types';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private report: (entries: unknown[]) => void) {}
    observe() { this.report([{ contentRect: { width: 1028 } }]); }
    disconnect() {}
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const stop = (id: number, name: string, nameBn: string, pathMetres: number) => ({ id, name, nameBn, lat: 23, lng: 90, pathMetres });
const route = {
  id: 'r', name: 'Dhaka – Narsingdi', nameBn: null, origin: 'Dhaka', destination: 'Narsingdi',
  stops: [stop(1, 'Dhaka', 'ঢাকা', 0), stop(2, 'Bhulta', 'ভুলতা', 4000), stop(3, 'Narsingdi', 'নরসিংদী', 10_000)],
} as unknown as BusRoute;
const bus = (id: string, metres: number | null) => ({
  id, name: id, plate: null, route, status: metres === null ? 'offline' : 'online',
  progress: metres === null ? null : { metres, direction: 'outbound' }, location: null,
}) as unknown as Bus;
const show = (ui: React.ReactNode) => render(<SettingsProvider><MemoryRouter>{ui}</MemoryRouter></SettingsProvider>);

it('puts stops and buses at their share of the road, and leaves out buses with no known place', () => {
  const { container } = show(<Corridor route={route} buses={[bus('Halfway', 5000), bus('Silent', null)]} />);
  const lefts = [...container.querySelectorAll<HTMLElement>('.stop-mark')].map((mark) => mark.style.left);
  expect(lefts[0]).toContain('0%');
  expect(lefts[1]).toContain('40%');
  expect(lefts[2]).toContain('100%');
  expect(container.querySelector<SVGElement>('.bus-on-line svg')!.style.left).toContain('50%');
  expect(screen.getByRole('link', { name: /Halfway/ }).getAttribute('href')).toBe('/bus/Halfway');
  expect(screen.queryByText('Silent')).toBeNull();
});

it('names stops in Bangla when Bangla is chosen', () => {
  localStorage.setItem('lang', 'bn');
  show(<Corridor route={route} buses={[]} />);
  expect(screen.getByText('ভুলতা')).toBeTruthy();
});

it('draws one bar for each minute, and counts only minutes with a signal', () => {
  const minutes = [{ age: 0, updates: 2, speedKmh: 30 }, { age: 5, updates: 1, speedKmh: 20 }];
  const { container } = show(<SignalStrip busId="a" activity={{ endsAt: '', minutes: 60, buses: { a: minutes } }} />);
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Heard from in 2 of the last 60 minutes');
  expect(container.querySelectorAll('.fill-cobalt')).toHaveLength(2);
  expect(container.querySelectorAll('.fill-line-strong')).toHaveLength(58);
});

it('writes Bangla positions, distances and times naturally', () => {
  const { between } = messages.bn.position;
  expect(between('ঢাকা', 'ভুলতা')).toBe('ঢাকা ও ভুলতার মাঝে');
  expect(between('পাঁচদোনা', 'সাহেপ্রতাপ')).toBe('পাঁচদোনা ও সাহেপ্রতাপের মাঝে');
  const bn = createFormatter('bn', messages.bn);
  expect(bn.distance(42_200)).toBe('৪২ কিমি');
  expect(bn.time('2026-01-05T09:05:30Z')).toBe('দুপুর ৩:০৫');
  expect(createFormatter('en', messages.en).time('2026-01-05T09:05:30Z').replace(/\s/g, ' ')).toBe('3:05 PM');
});
