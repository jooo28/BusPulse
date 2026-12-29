import L from 'leaflet';
import type { Bus } from '../lib/types';

const MOVING_KMH = 3;

const element = (tag: string, className: string) => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

/** The puck is the exact GPS point and points the way the bus moves; the tag names it. */
export function createBusIcon() {
  const root = element('div', 'bus-pin');
  root.append(element('span', 'bus-pin-ping'), element('span', 'bus-pin-puck'), element('div', 'bus-pin-tag'));
  return L.divIcon({ className: '', html: root, iconSize: [0, 0] });
}

/** Names come from the database, so they are only ever set as text, not HTML. */
export function updateBusIcon(marker: HTMLElement | undefined, bus: Bus, isSelected: boolean, statusText: string) {
  const root = marker?.querySelector<HTMLElement>('.bus-pin');
  const tag = root?.querySelector<HTMLElement>('.bus-pin-tag');
  const puck = root?.querySelector<HTMLElement>('.bus-pin-puck');
  if (!marker || !root || !tag || !puck) return;
  root.dataset.status = bus.status;
  root.dataset.selected = String(isSelected);
  tag.textContent = bus.name;
  marker.setAttribute('aria-label', `${bus.name}, ${statusText}`);
  // A parked phone reports heading 0, which would wrongly point north.
  const heading = bus.location?.heading;
  const isMoving = bus.status === 'online' && heading != null && (bus.location?.speedKmh ?? 0) >= MOVING_KMH;
  root.dataset.moving = String(isMoving);
  puck.style.rotate = isMoving ? `${heading}deg` : '';
}

/** One ring, only when a new GPS update has really arrived. */
export function showUpdateReceived(marker: HTMLElement | undefined) {
  const ping = marker?.querySelector<HTMLElement>('.bus-pin-ping');
  if (!ping) return;
  delete ping.dataset.active;
  void ping.offsetWidth; // Restarts the animation if the last one is still running.
  ping.dataset.active = '';
}
