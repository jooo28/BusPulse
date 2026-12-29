import { lazy, Suspense, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { BusBoard } from '../components/BusBoard';
import { Corridor } from '../components/Corridor';
import { byFreshness, ConnectionNote, useRouteEnds, useStopName } from '../components/fleet-ui';
import { Button, ButtonLink, EmptyState, Loading } from '../components/ui';
import { useFleet } from '../lib/fleet';
import { usePageTitle } from '../lib/hooks';
import { roadMetres, routePosition } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { Bus, MapRoute } from '../lib/types';

const LiveMap = lazy(() => import('../components/LiveMap'));

function Stops({ route, buses }: { route: MapRoute; buses: Bus[] }) {
  const { t, format } = useSettings();
  const stopName = useStopName();
  const recent = buses.filter((bus) => bus.status === 'online' || bus.status === 'stale');
  const busesAt = (index: number) => recent.filter((bus) => {
    const position = routePosition(bus);
    return position?.kind === 'at' && position.index === index;
  });
  return (
    <table className="w-full text-left">
      <thead className="text-sm text-muted">
        <tr className="[&>th]:pb-2 [&>th]:font-semibold">
          <th scope="col" colSpan={2}>{t.routes.stop}</th>
          <th scope="col" className="text-right">{t.routes.fromPrevious}</th>
          <th scope="col" className="pl-3 text-right">{t.routes.fromStart}</th>
        </tr>
      </thead>
      <tbody>
        {route.stops.map((stop, index) => {
          const previous = route.stops[index - 1];
          const leg = previous && stop.pathMetres !== null && previous.pathMetres !== null ? stop.pathMetres - previous.pathMetres : null;
          const kind = index === 0 ? 'start' : index === route.stops.length - 1 ? 'end' : 'stop';
          const here = busesAt(index);
          return (
            <tr key={stop.id} className="border-t border-line align-top [&>*]:py-3">
              <td className="w-7 pt-3.5!"><span aria-hidden data-kind={kind} className={`stop-mark ${kind === 'stop' ? 'mt-0.5 ml-0.5' : ''}`} /></td>
              <th scope="row">
                <span className="text-lg">{stopName(stop)}</span>
                {kind !== 'stop' && <span className="block text-sm font-normal text-muted">{t.map[kind]}</span>}
                {here.length > 0 && <span className="block text-sm font-semibold">{t.routes.hereNow(here.map((bus) => bus.name).join(', '))}</span>}
              </th>
              <td className="text-right text-muted">{leg !== null && `+${format.distance(leg, true)}`}</td>
              <td className="pl-3 text-right font-semibold">{stop.pathMetres !== null && format.distance(stop.pathMetres, true)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Content({ route }: { route: MapRoute }) {
  const { buses } = useFleet();
  const { t, format } = useSettings();
  const navigate = useNavigate();
  const [from, to] = useRouteEnds()(route);
  const onRoute = useMemo(() => buses.filter((bus) => bus.route?.id === route.id).sort(byFreshness), [buses, route.id]);
  const shownRoutes = useMemo(() => [route], [route]);
  const metres = roadMetres(route);
  usePageTitle(t.routes.fromTo(from, to));
  return (
    <>
      <div className="wrap pt-8 pb-6 sm:pt-12">
        <h1 className="text-[clamp(2.25rem,6vw,4.75rem)] leading-[1.02] in-[[lang=bn]]:leading-[1.3]">{t.routes.fromTo(from, to)}</h1>
        <p className="mt-4 mb-8 text-lg text-muted">
          {[metres !== null && t.routes.byRoad(format.distance(metres)), t.routes.stopCount(format.number(route.stops.length)), t.routes.liveCount(format.number(onRoute.filter((bus) => bus.status === 'online').length))].filter(Boolean).join(', ')}
        </p>
        <Corridor route={route} buses={onRoute} />
      </div>
      <div className="grid border-y border-line bg-surface lg:grid-cols-[1.35fr_1fr]">
        <Suspense fallback={<Loading className="h-[clamp(20rem,60vh,40rem)] bg-map" />}>
          <LiveMap buses={onRoute} routes={shownRoutes} isPreview onSelect={(id) => void navigate(`/bus/${id}`)} className="h-[clamp(20rem,60vh,40rem)] lg:h-auto lg:min-h-150" />
        </Suspense>
        <section className="gutter-right pl-[clamp(1rem,3.4vw,3rem)] py-8">
          <h2 className="mb-5 text-xl">{t.routes.stops}</h2>
          <Stops route={route} buses={onRoute} />
          <p className="mt-4 border-t border-line pt-4 text-sm text-muted">{route.path ? t.routes.roadSource : t.routes.noRoad}</p>
        </section>
      </div>
      <section className="wrap py-12">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6"><h2 className="text-xl">{t.routes.buses}</h2><ConnectionNote /></div>
        {onRoute.length > 0 ? <BusBoard buses={onRoute} /> : <EmptyState title={t.routes.noBuses} body={t.routes.noBusesBody} />}
      </section>
    </>
  );
}

export default function RouteDetails() {
  const { id } = useParams();
  const { routes, phase, refresh } = useFleet();
  const { t } = useSettings();
  usePageTitle(t.routes.title);
  const route = routes?.find((item) => item.id === id);
  if (route) return <Content route={route} />;
  return (
    <div className="wrap flex flex-1 flex-col justify-center py-10">
      {routes ? (
        <EmptyState isPageTitle title={t.routes.notFound} body={t.routes.notFoundBody}><ButtonLink to="/routes" variant="primary">{t.routes.all}</ButtonLink></EmptyState>
      ) : phase === 'error' ? (
        <div role="alert"><EmptyState isPageTitle title={t.error.title} body={t.error.body}><Button variant="primary" onClick={refresh}>{t.retry}</Button></EmptyState></div>
      ) : <Loading />}
    </div>
  );
}
