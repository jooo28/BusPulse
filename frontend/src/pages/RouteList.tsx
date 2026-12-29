import { Link } from 'react-router';
import { Corridor } from '../components/Corridor';
import { useRouteEnds } from '../components/fleet-ui';
import { Button, EmptyState, Loading } from '../components/ui';
import { useFleet } from '../lib/fleet';
import { usePageTitle } from '../lib/hooks';
import { roadMetres } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { MapRoute } from '../lib/types';

function RouteEntry({ route }: { route: MapRoute }) {
  const { buses } = useFleet();
  const { t, format } = useSettings();
  const [from, to] = useRouteEnds()(route);
  const metres = roadMetres(route);
  const live = buses.filter((bus) => bus.route?.id === route.id && bus.status === 'online').length;
  return (
    <li className="border-t-2 border-ink pt-5 pb-10">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
        <h2 className="text-2xl"><Link to={`/routes/${route.id}`} className="underline-offset-6 hover:underline">{t.routes.fromTo(from, to)}</Link></h2>
        <p className="flex flex-wrap gap-x-6 text-muted">
          {metres !== null && <span>{t.routes.byRoad(format.distance(metres))}</span>}
          <span>{t.routes.stopCount(format.number(route.stops.length))}</span>
          <span>{t.routes.liveCount(format.number(live))}</span>
        </p>
      </div>
      <Corridor route={route} buses={buses} />
    </li>
  );
}

export default function RouteList() {
  const { routes, phase, refresh } = useFleet();
  const { t } = useSettings();
  usePageTitle(t.routes.title);
  return (
    <div className="wrap flex-1 pt-8 pb-16 sm:pt-12">
      <h1 className="text-3xl">{t.routes.title}</h1>
      <p className="mt-3 mb-10 max-w-[60ch] text-lg text-muted">{t.routes.intro}</p>
      {routes && routes.length > 0 && <ul>{routes.map((route) => <RouteEntry key={route.id} route={route} />)}</ul>}
      {routes?.length === 0 && <EmptyState title={t.routes.none} body={t.routes.noneBody} />}
      {!routes && (phase === 'error'
        ? <div role="alert"><EmptyState title={t.error.title} body={t.error.body}><Button variant="primary" onClick={refresh}>{t.retry}</Button></EmptyState></div>
        : <Loading />)}
    </div>
  );
}
