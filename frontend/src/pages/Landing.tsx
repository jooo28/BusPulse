import { ArrowUpRight, MapPinned } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useNavigate } from 'react-router';
import { Corridor } from '../components/Corridor';
import { ConnectionNote, STATUSES, useRouteEnds, useStopName } from '../components/fleet-ui';
import { ButtonLink, ExternalLink, Loading, StatusGlyph } from '../components/ui';
import { useFleet } from '../lib/fleet';
import { usePageTitle } from '../lib/hooks';
import { roadMetres } from '../lib/route-position';
import { useSettings } from '../lib/settings';
import type { MapRoute } from '../lib/types';

const LiveMap = lazy(() => import('../components/LiveMap'));
const MESSENGER_URL = import.meta.env.VITE_MESSENGER_URL;

function Hero({ route }: { route: MapRoute | undefined }) {
  const { t } = useSettings();
  return (
    <section className="wrap pt-10 pb-8 sm:pt-16 lg:pt-20">
      <h1 lang="en" className="display text-[8.4vw] leading-[0.94] whitespace-nowrap md:text-[min(7.7vw,7.35rem)] tracking-[-0.045em]!">
        <span className="block">EVERY BUS.</span> <span className="block">EVERY MOMENT.</span>
      </h1>
      <div className="mt-7 grid items-end gap-x-12 gap-y-6 lg:mt-10 lg:grid-cols-[1fr_auto]">
        <p className="max-w-[46ch] text-xl font-medium">{t.landing.intro}</p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/live" variant="primary" className="min-h-13 px-6 text-lg"><MapPinned className="size-5" aria-hidden />{t.landing.cta}</ButtonLink>
          {route && <ButtonLink to={`/routes/${route.id}`} className="min-h-13 px-6 text-lg">{t.landing.seeRoute}</ButtonLink>}
        </div>
      </div>
    </section>
  );
}

function LivePreview({ route }: { route: MapRoute | undefined }) {
  const { buses, routes, phase } = useFleet();
  const { t, format } = useSettings();
  const navigate = useNavigate();
  const live = buses.filter((bus) => bus.status === 'online').length;
  return (
    <section aria-labelledby="now" className="pb-16">
      <div className="wrap">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t-2 border-ink pt-3">
          <h2 id="now" className="text-lg">{t.landing.now}</h2>
          <p className="text-muted">
            {phase === 'error' ? t.error.title : phase === 'ready' && (live > 0 ? t.landing.liveCount(format.number(live), format.number(buses.length)) : t.landing.noneLive)}
          </p>
        </div>
        {route && <Corridor route={route} buses={buses} className="mb-4" />}
      </div>
      <Suspense fallback={<Loading className="h-[clamp(20rem,58vh,34rem)] bg-map" />}>
        <LiveMap buses={buses} routes={routes} isPreview onSelect={(id) => void navigate(`/live?bus=${id}`)} className="h-[clamp(20rem,58vh,34rem)] border-y border-line" />
      </Suspense>
      <div className="wrap pt-2"><ConnectionNote /></div>
    </section>
  );
}

function HowItWorks() {
  const { t, format } = useSettings();
  return (
    <section className="wrap py-14 sm:py-20">
      <h2 className="max-w-[22ch] text-3xl">{t.landing.howTitle}</h2>
      <ol className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-3">
        {t.landing.how.map(({ title, body }, index) => (
          <li key={title} className="border-t-2 border-ink pt-4">
            <span aria-hidden className="display block text-2xl">{format.number(index + 1)}</span>
            <h3 className="mt-3 text-lg">{title}</h3>
            <p className="mt-1.5 max-w-[44ch] text-muted">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What the product shows, taught with the same marks the map uses. */
function Features() {
  const { t, format } = useSettings();
  const { onlineSeconds, offlineSeconds } = useFleet();
  const limits = { online: format.duration(onlineSeconds), stale: format.duration(onlineSeconds), offline: format.duration(offlineSeconds), waiting: '' };
  return (
    <section className="border-y border-line bg-surface">
      <div className="wrap grid gap-x-16 gap-y-14 py-14 sm:py-20 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl">{t.landing.honestTitle}</h2>
          <p className="mt-3 max-w-[52ch] text-muted">{t.landing.honestBody}</p>
          <dl className="mt-6">
            {STATUSES.map((status) => (
              <div key={status} className="grid gap-x-4 border-t border-line py-3 sm:grid-cols-[10rem_1fr]">
                <dt className="flex items-start gap-3 font-bold"><span className="mt-0.5 grid w-5 justify-items-start"><StatusGlyph status={status} /></span>{t.status[status]}</dt>
                <dd className="text-muted max-sm:pl-8">{t.landing.statusMeaning[status](limits[status])}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="text-2xl">{t.landing.readTitle}</h2>
          <p className="mt-3 max-w-[52ch] text-muted">{t.landing.readBody}</p>
          <dl className="mt-6">
            {t.landing.reads.map(({ term, meaning }) => (
              <div key={term} className="grid gap-x-4 border-t border-line py-3 sm:grid-cols-[10rem_1fr]">
                <dt className="font-bold">{term}</dt>
                <dd className="text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function RouteIntroduction({ route }: { route: MapRoute }) {
  const { t, format } = useSettings();
  const stopName = useStopName();
  const [from, to] = useRouteEnds()(route);
  const metres = roadMetres(route);
  return (
    <section className="on-midnight bg-midnight text-white dark:border-y dark:border-line">
      <div className="wrap grid gap-x-16 gap-y-10 py-14 sm:py-20 lg:grid-cols-[1fr_minmax(0,30rem)]">
        <div className="flex flex-col items-start">
          <h2 className="text-3xl">{t.routes.fromTo(from, to)}</h2>
          <p className="mt-4 max-w-[50ch] text-lg text-on-midnight">{t.landing.routeBody}</p>
          {metres !== null && <p className="mt-8 lg:mt-auto"><span className="display block text-[clamp(3.5rem,9vw,6.5rem)] leading-none">{format.distance(metres)}</span><span className="text-on-midnight">{t.landing.routeLength(format.number(route.stops.length))}</span></p>}
        </div>
        <div>
          <ol>
            {route.stops.map((stop) => (
              <li key={stop.id} className="flex items-baseline justify-between gap-4 border-t border-white/20 py-3">
                <span className="text-lg font-semibold">{stopName(stop)}</span>
                {stop.pathMetres !== null && <span className="text-on-midnight">{format.distance(stop.pathMetres)}</span>}
              </li>
            ))}
          </ol>
          <ButtonLink to={`/routes/${route.id}`} variant="inverse" className="mt-5">{t.landing.routeCta}</ButtonLink>
        </div>
      </div>
    </section>
  );
}

function GoodToKnow() {
  const { t } = useSettings();
  return (
    <section className="wrap grid gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-[1fr_2fr]">
      <h2 className="text-2xl">{t.landing.infoTitle}</h2>
      <dl className="grid gap-x-12 gap-y-7 sm:grid-cols-2">
        {t.landing.info.map(({ question, answer }) => (
          <div key={question}>
            <dt className="text-lg font-bold">{question}</dt>
            <dd className="mt-1 text-muted">{answer}</dd>
          </div>
        ))}
        {MESSENGER_URL && (
          <div>
            <dt className="text-lg font-bold">{t.landing.messengerTitle}</dt>
            <dd className="mt-1 text-muted">{t.landing.messengerBody}</dd>
            <dd className="mt-3"><ExternalLink href={MESSENGER_URL}>{t.landing.messengerOpen}<ArrowUpRight className="size-4.5" aria-hidden /></ExternalLink></dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function ForOperators() {
  const { t } = useSettings();
  return (
    <section className="border-t border-line bg-sunken">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-12 gap-y-6 py-12">
        <div>
          <h2 className="text-2xl">{t.landing.operatorTitle}</h2>
          <p className="mt-2 max-w-[62ch] text-muted">{t.landing.operatorBody}</p>
        </div>
        <ButtonLink to="/admin">{t.landing.operatorCta}</ButtonLink>
      </div>
    </section>
  );
}

export default function Landing() {
  const { routes } = useFleet();
  const { t } = useSettings();
  usePageTitle(t.appName);
  const route = routes?.[0];
  return (
    <>
      <Hero route={route} />
      <LivePreview route={route} />
      <HowItWorks />
      <Features />
      {route && <RouteIntroduction route={route} />}
      <GoodToKnow />
      <ForOperators />
    </>
  );
}
