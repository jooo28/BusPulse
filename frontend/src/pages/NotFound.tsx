import { ButtonLink } from '../components/ui';
import { usePageTitle } from '../lib/hooks';
import { useSettings } from '../lib/settings';

/** The line simply ends here. */
export default function NotFound() {
  const { t, format } = useSettings();
  usePageTitle(t.notFound.title);
  return (
    <div className="flex flex-1 flex-col justify-center py-14">
      <div aria-hidden className="flex items-center"><span className="h-1.5 w-[clamp(6rem,38vw,34rem)] bg-cobalt" /><span data-kind="end" className="stop-mark -ml-1 outline-2 outline-page" /></div>
      <div className="wrap mt-8">
        <p className="display text-[clamp(4rem,14vw,10rem)] leading-none">{format.number(404)}</p>
        <h1 className="mt-4 text-2xl">{t.notFound.title}</h1>
        <p className="mt-2 mb-5 max-w-[50ch] text-muted">{t.notFound.body}</p>
        <div className="flex flex-wrap gap-2"><ButtonLink to="/live" variant="primary">{t.landing.cta}</ButtonLink><ButtonLink to="/">{t.notFound.home}</ButtonLink></div>
      </div>
    </div>
  );
}
