import { ArrowUpRight } from 'lucide-react';
import { lazy, Suspense, useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { BusReadout, WhereIsIt } from '../components/BusReadout';
import { CopyButton } from '../components/CopyButton';
import { Corridor } from '../components/Corridor';
import { RouteName } from '../components/fleet-ui';
import { SpeedChart } from '../components/SpeedChart';
import { Button, ButtonLink, EmptyState, ExternalLink, Loading, Plate, StatusMark } from '../components/ui';
import { api } from '../lib/api';
import { useFleet, useRoutesOf } from '../lib/fleet';
import { usePageTitle, useResource } from '../lib/hooks';
import { useSettings } from '../lib/settings';
import type { Bus, TrackPoint } from '../lib/types';

const LiveMap = lazy(() => import('../components/LiveMap'));
const HISTORY_MINUTES = 120;
const REFRESH_MS = 30_000;
const LOG_ROWS = 20;

function useHistory(id: string) {
  const load = useCallback((signal: AbortSignal) => api.history(id, HISTORY_MINUTES, signal), [id]);
  return useResource(load, REFRESH_MS).data?.points ?? null;
}

function MapKey({ hasTrail }: { hasTrail: boolean }) {
  const { t } = useSettings();
  return (
    <ul aria-label={t.map.key} className="wrap flex flex-wrap gap-x-6 gap-y-1 py-2.5 text-sm text-muted">
      <li className="flex items-center gap-2"><span aria-hidden className="h-1 w-6 bg-cobalt" />{t.map.road}</li>
      {hasTrail && <li className="flex items-center gap-2"><span aria-hidden className="w-6 border-t-4 border-dotted border-ink" />{t.map.trail}</li>}
      {(['start', 'stop', 'end'] as const).map((kind) => <li key={kind} className="flex items-center gap-2"><span aria-hidden data-kind={kind} className="stop-mark" />{t.map[kind]}</li>)}
    </ul>
  );
}

function History({ points }: { points: TrackPoint[] }) {
  const { t, format } = useSettings();
  const { now } = useFleet();
  if (points.length === 0) return <p className="text-muted">{t.bus.noRecent}</p>;
  return (
    <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[3fr_2fr]">
      <SpeedChart points={points} now={now} minutes={HISTORY_MINUTES} />
      <div>
        <h3 id="gps-log" className="mb-3 text-base">{t.bus.recent}</h3>
        <div role="region" aria-labelledby="gps-log" tabIndex={0} className="max-h-60 overflow-y-auto border-y border-line">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-page text-muted"><tr className="[&>th]:py-1.5 [&>th]:font-semibold"><th scope="col">{t.bus.time}</th><th scope="col" className="text-right">{t.bus.speed}</th><th scope="col" className="text-right">{t.bus.coordinates}</th></tr></thead>
            <tbody>
              {points.slice(-LOG_ROWS).reverse().map((point) => (
                <tr key={point.recordedAt} className="border-t border-line [&>td]:py-1.5">
                  <td>{format.moment(point.recordedAt, now)}</td>
                  <td className="text-right">{point.speedKmh !== null && format.speed(point.speedKmh)}</td>
                  <td className="narrow text-right text-muted">{format.coordinates(point.lat, point.lng)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Content({ bus }: { bus: Bus }) {
  const { t } = useSettings();
  usePageTitle(bus.name);
  const routes = useRoutesOf(bus);
  const history = useHistory(bus.id);
  const trail = history ?? undefined;
  const onMap = useMemo(() => [bus], [bus]);
  const route = routes?.[0];
  const { location } = bus;
  return (
    <>
      <div className="wrap flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-8 pb-6 sm:pt-12">
        <div>
          <h1 className="text-3xl">{bus.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <StatusMark status={bus.status} />
            {bus.plate && <Plate>{bus.plate}</Plate>}
            {bus.route ? <Link to={`/routes/${bus.route.id}`} className="inline-block py-1 font-semibold underline underline-offset-4"><RouteName route={bus.route} /></Link> : <span className="text-muted">{t.bus.noRoute}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={window.location.href} label={t.bus.share} copiedLabel={t.bus.shared} />
          {location && <ExternalLink href={`https://maps.google.com/?q=${location.lat},${location.lng}`}>{t.bus.google}<ArrowUpRight className="size-4.5" aria-hidden /></ExternalLink>}
        </div>
      </div>
      <div className={`grid border-y border-line bg-surface ${location ? 'lg:grid-cols-[minmax(26rem,2fr)_4fr]' : ''}`}>
        <section aria-label={t.bus.position} className="flex flex-col gutter-left gap-6 pr-[clamp(1rem,3.4vw,3rem)] py-7 lg:pr-8">
          <WhereIsIt bus={bus} isLarge />
          <BusReadout bus={bus} />
        </section>
        {location && (
          <Suspense fallback={<Loading className="h-96 bg-map" />}>
            <LiveMap buses={onMap} selectedId={bus.id} routes={routes} trail={trail} className="h-[clamp(20rem,52vh,30rem)] max-lg:row-start-1 lg:h-auto lg:min-h-130" />
          </Suspense>
        )}
      </div>
      {location && <MapKey hasTrail={(history?.length ?? 0) > 1} />}
      {route && (
        <section className="wrap pt-10">
          <h2 className="mb-5 text-xl">{t.bus.onRoute}</h2>
          <Corridor route={route} buses={onMap} />
          {location && !bus.progress && <p className="mt-2 text-muted">{bus.status === 'offline' ? t.bus.corridorOffline : t.bus.offRoad}</p>}
        </section>
      )}
      {location && (
        <section className="wrap pt-12 pb-16">
          <h2 className="mb-5 text-xl">{t.bus.history}</h2>
          {history ? <History points={history} /> : <Loading />}
        </section>
      )}
      {!location && <div className="h-16" />}
    </>
  );
}

export default function BusDetails() {
  const { id } = useParams();
  const { buses, phase, refresh } = useFleet();
  const { t } = useSettings();
  usePageTitle(t.live.title);
  const bus = buses.find((item) => item.id === id);
  if (bus) return <Content key={bus.id} bus={bus} />;
  return (
    <div className="wrap flex flex-1 flex-col justify-center py-10">
      {phase === 'loading' && <Loading />}
      {phase === 'error' && <div role="alert"><EmptyState isPageTitle title={t.error.title} body={t.error.body}><Button variant="primary" onClick={refresh}>{t.retry}</Button></EmptyState></div>}
      {phase === 'ready' && <EmptyState isPageTitle title={t.bus.notFound} body={t.bus.notFoundBody}><ButtonLink to="/live" variant="primary">{t.landing.cta}</ButtonLink></EmptyState>}
    </div>
  );
}
