import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { roadMetres, routePosition } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { Bus, BusRoute } from '../lib/types';
import { useStopName } from './fleet-ui';

const LABEL_ROW = 22;
const LABEL_GAP = 10;
const MARGIN = 14;

type Label = { x: number; width: number };
type Placed = { left: number; row: number };

/**
 * Finds a place for every label, from left to right: beside its point in the
 * first row if there is room, otherwise in a further row at the end of a thin
 * leader line. Neither labels nor leaders may cross another label.
 */
function placeInRows(labels: Label[], stripWidth: number): Placed[] {
  const placed: (Placed & Label)[] = [];
  const order = labels.map((_, index) => index).sort((a, b) => labels[a]!.x - labels[b]!.x);
  const result: Placed[] = [];
  order.forEach((index, position) => {
    const { x, width } = labels[index]!;
    const nextX = labels[order[position + 1] ?? -1]?.x ?? Infinity;
    const lefts = [x - width / 2, x - width + LABEL_GAP].map((left) => Math.max(0, Math.min(stripWidth - width, left)));
    const isFree = (left: number, row: number) =>
      left + width < nextX - 4 &&
      placed.every((other) => {
        if (other.row === row) return left > other.left + other.width + LABEL_GAP || left + width + LABEL_GAP < other.left;
        if (other.row > row) return other.x < left - 4 || other.x > left + width + 4;
        return x < other.left - 4 || x > other.left + other.width + 4;
      });
    const free = Array.from({ length: labels.length }, (_, row) => lefts.map((left) => ({ left, row }))).flat().find(({ left, row }) => isFree(left, row));
    const choice = free ?? { left: lefts[1]!, row: Math.max(-1, ...placed.map(({ row }) => row)) + 1 };
    placed.push({ ...choice, x, width });
    result[index] = choice;
  });
  return result;
}

const font = { stop: '650 14px "Archivo Variable", "Anek Bangla Variable"', bus: '700 14px "Archivo Variable", "Anek Bangla Variable"' };
let canvas: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string, kind: keyof typeof font) {
  canvas ??= document.createElement('canvas').getContext('2d');
  if (!canvas) return text.length * 9;
  canvas.font = font[kind];
  return Math.ceil(canvas.measureText(text).width * 1.06) + 2;
}

/** How far along the line a bus is, from 0 to 1. Null when that is not known now. */
function shareOf(bus: Bus, route: BusRoute) {
  const total = roadMetres(route);
  if (total) return bus.progress && Math.min(1, bus.progress.metres / total);
  if (bus.status !== 'online' && bus.status !== 'stale') return null;
  const position = routePosition(bus);
  const spans = route.stops.length - 1;
  return position && spans > 0 ? (position.index + (position.kind === 'between' ? 0.5 : 0)) / spans : null;
}

type Props = { route: BusRoute; buses: Bus[]; className?: string };

/**
 * The route pulled straight. Stops and buses sit at their true road distance,
 * so the gaps between them can be read as distance.
 */
export function Corridor({ route, buses, className = '' }: Props) {
  const { t, format } = useSettings();
  const stopName = useStopName();
  const strip = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [, setFontsReady] = useState(false);

  useEffect(() => {
    if (!strip.current) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(strip.current);
    void document.fonts?.ready.then(() => setFontsReady(true));
    return () => observer.disconnect();
  }, []);

  const total = roadMetres(route);
  const xOf = (share: number) => MARGIN + share * (width - 2 * MARGIN);
  /** Relative, so points stay on the line even while the strip is being resized. */
  const leftOf = (share: number, offset = 0) => `calc(${share * 100}% + ${MARGIN - share * 2 * MARGIN + offset}px)`;
  const stops = route.stops
    .map((stop, index) => ({
      stop,
      name: stopName(stop),
      share: total ? stop.pathMetres === null ? null : stop.pathMetres / total : index / Math.max(1, route.stops.length - 1),
      kind: index === 0 ? 'start' : index === route.stops.length - 1 ? 'end' : 'stop',
    }))
    .flatMap((item) => (item.share === null ? [] : [{ ...item, share: item.share, x: xOf(item.share) }]));
  const onLine = buses.flatMap((bus) => {
    const share = bus.route?.id === route.id ? shareOf(bus, route) : null;
    return share === null ? [] : [{ bus, share, x: xOf(share) }];
  });
  if (stops.length < 2) return null;

  const stopLabels = placeInRows(stops.map(({ x, name }) => ({ x, width: textWidth(name, 'stop') })), width);
  const busLabels = placeInRows(onLine.map(({ x, bus }) => ({ x, width: textWidth(bus.name, 'bus') + 16 })), width);
  const above = onLine.length === 0 ? 20 : 44 + Math.max(...busLabels.map(({ row }) => row)) * (LABEL_ROW + 6);
  const below = 26 + Math.max(...stopLabels.map(({ row }) => row)) * LABEL_ROW;

  return (
    <div className={className}>
      <div ref={strip} className="relative" style={{ height: above + below + LABEL_ROW }}>
        {width > 0 && (
          <>
            <div aria-hidden className="absolute h-1.5 bg-cobalt" style={{ left: MARGIN, right: MARGIN, top: above - 3 }} />
            <ol aria-label={t.routes.stopsInOrder}>
              {stops.map(({ stop, name, share, x, kind }, index) => {
                const { left, row } = stopLabels[index]!;
                return (
                  <li key={stop.id} className="text-sm leading-[1.375rem]">
                    {row > 0 && <span aria-hidden className="absolute w-px bg-line-strong" style={{ left: leftOf(share), top: above + 8, height: 14 + row * LABEL_ROW }} />}
                    <span aria-hidden data-kind={kind} className="stop-mark absolute -translate-1/2 outline-2 outline-page" style={{ left: leftOf(share), top: above }} />
                    <span className={`absolute bg-page px-0.5 text-[14px] whitespace-nowrap ${kind === 'stop' ? 'font-[650]' : 'font-extrabold'}`} style={{ left: leftOf(share, left - x), top: above + 14 + row * LABEL_ROW }}>{name}</span>
                    {stop.pathMetres !== null && <span className="sr-only">, {format.distance(stop.pathMetres)}</span>}
                  </li>
                );
              })}
            </ol>
            {onLine.length > 0 && (
              <ul aria-label={t.routes.busesOnLine}>
                {onLine.map(({ bus, share, x }, index) => {
                  const { left, row } = busLabels[index]!;
                  const labelTop = above - 44 - row * (LABEL_ROW + 6);
                  const isReturn = bus.progress?.direction === 'return';
                  return (
                    <li key={bus.id} className="bus-on-line" data-status={bus.status}>
                      <span aria-hidden className="absolute w-0.5 bg-ink" style={{ left: leftOf(share, -1), top: labelTop + 22, height: above - labelTop - 22 }} />
                      <svg aria-hidden viewBox="0 0 24 24" className={`absolute size-6 -translate-1/2 stroke-navy stroke-[2.5] ${bus.status === 'online' ? 'fill-lime' : 'fill-[#ffa05c]'}`} style={{ left: leftOf(share), top: above }}>
                        {bus.progress?.direction ? <path d="M4 5h9l8 7-8 7H4z" transform={isReturn ? 'rotate(180 12 12)' : undefined} /> : <rect x="5" y="5" width="14" height="14" />}
                      </svg>
                      <Link
                        to={`/bus/${bus.id}`}
                        className="absolute inline-flex h-6 items-center rounded-sm bg-ink px-2 text-[14px] font-bold whitespace-nowrap text-surface before:absolute before:-inset-x-1 before:-inset-y-2 hover:bg-cobalt"
                        style={{ left: leftOf(share, left - x), top: labelTop }}
                      >
                        {bus.name}<span className="sr-only">, {t.status[bus.status]}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
