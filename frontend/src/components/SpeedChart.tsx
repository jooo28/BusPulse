import { useState, type PointerEvent } from 'react';
import { useSettings } from '../lib/settings';
import type { TrackPoint } from '../lib/types';

const HEIGHT = 150;
const WIDTH = 1000;
const GAP_MS = 5 * 60_000;
const GRID_STEP = 20;

type Sample = { at: number; speed: number; iso: string };

/** Breaks the line where the phone was silent, instead of drawing a speed nobody measured. */
function segments(samples: Sample[]) {
  const parts: Sample[][] = [];
  samples.forEach((sample, index) => {
    const previous = samples[index - 1];
    if (!previous || sample.at - previous.at > GAP_MS) parts.push([]);
    parts.at(-1)!.push(sample);
  });
  return parts;
}

export function SpeedChart({ points, now, minutes }: { points: TrackPoint[]; now: number; minutes: number }) {
  const { t, format } = useSettings();
  const [chosen, setChosen] = useState<Sample | null>(null);
  const samples = points.flatMap((point) => (point.speedKmh === null ? [] : [{ at: Date.parse(point.recordedAt), speed: point.speedKmh, iso: point.recordedAt }]));
  if (samples.length < 2) return null;

  const start = now - minutes * 60_000;
  const fastest = Math.max(...samples.map(({ speed }) => speed));
  const top = Math.max(GRID_STEP * 2, Math.ceil(fastest / GRID_STEP) * GRID_STEP);
  const x = (at: number) => Math.min(WIDTH, Math.max(0, ((at - start) / (now - start)) * WIDTH));
  const y = (speed: number) => HEIGHT - (speed / top) * HEIGHT;
  const line = (part: Sample[]) => part.map(({ at, speed }, index) => `${index ? 'L' : 'M'}${x(at).toFixed(1)} ${y(speed).toFixed(1)}`).join('');
  const grid = Array.from({ length: top / GRID_STEP + 1 }, (_, index) => index * GRID_STEP);

  const choose = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = start + ((event.clientX - box.left) / box.width) * (now - start);
    setChosen(samples.reduce((best, sample) => (Math.abs(sample.at - at) < Math.abs(best.at - at) ? sample : best)));
  };
  const shown = chosen ?? samples.at(-1)!;
  const left = `${x(shown.at) / 10}%`;

  return (
    <figure>
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <span className="font-semibold">{t.bus.speedChart}</span>
        <span className="text-sm text-muted">{format.moment(shown.iso, now)} <span className="font-bold text-ink">{format.speed(shown.speed)}</span></span>
      </figcaption>
      <div className="grid grid-cols-[2.25rem_1fr]">
        <div aria-hidden className="relative text-xs text-muted">
          {grid.map((speed) => <span key={speed} className="absolute right-2 -translate-y-1/2" style={{ top: y(speed) }}>{format.number(speed)}</span>)}
        </div>
        <div className="relative touch-pan-y" style={{ height: HEIGHT }} onPointerMove={choose} onPointerDown={choose} onPointerLeave={() => setChosen(null)}>
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={t.bus.speedChartLabel(format.speed(fastest))} className="size-full overflow-visible">
            {grid.map((speed) => <line key={speed} x1="0" x2={WIDTH} y1={y(speed)} y2={y(speed)} className={speed === 0 ? 'stroke-line-strong' : 'stroke-line'} vectorEffect="non-scaling-stroke" />)}
            {segments(samples).map((part) => (
              <path key={part[0]!.at} d={part.length > 1 ? line(part) : `${line(part)}h2`} fill="none" className="stroke-cobalt" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {chosen && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-ink" style={{ left }} />}
          <span aria-hidden className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full bg-cobalt outline-2 outline-surface" style={{ left, top: y(shown.speed) }} />
        </div>
        <p aria-hidden className="col-start-2 mt-1.5 flex justify-between text-xs text-muted">
          <span>{format.time(new Date(start).toISOString())}</span><span>{format.time(new Date(start + (now - start) / 2).toISOString())}</span><span>{format.time(new Date(now).toISOString())}</span>
        </p>
      </div>
    </figure>
  );
}
