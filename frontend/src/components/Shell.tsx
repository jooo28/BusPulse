import { Activity, KeyRound, Languages, MapPinned, Moon, Route as RouteIcon, Sun } from 'lucide-react';
import { Suspense } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useSettings } from '../lib/settings';
import { Mark, Wordmark } from './brand';
import { ErrorBoundary } from './ErrorBoundary';
import { Loading } from './ui';

const MESSENGER_URL = import.meta.env.VITE_MESSENGER_URL;

function useNavItems() {
  const { t } = useSettings();
  return [
    { to: '/live', label: t.nav.live, Icon: MapPinned },
    { to: '/routes', label: t.nav.routes, Icon: RouteIcon },
    { to: '/dashboard', label: t.nav.dashboard, Icon: Activity },
    { to: '/admin', label: t.nav.admin, Icon: KeyRound },
  ];
}

const TOGGLE = 'grid min-h-11 min-w-11 place-items-center gap-0.5 rounded-md text-sm font-semibold text-on-midnight hover:bg-white/10 hover:text-white';

function Preferences() {
  const { t, theme, toggleTheme, toggleLanguage, lang } = useSettings();
  const themeLabel = theme === 'dark' ? t.toLight : t.toDark;
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  return (
    <>
      <button type="button" onClick={toggleLanguage} lang={lang === 'en' ? 'bn' : 'en'} className={`${TOGGLE} px-2 max-md:flex max-md:gap-1.5`}>
        <Languages className="size-5" aria-hidden />{t.switchLanguage}
      </button>
      <button type="button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className={TOGGLE}><ThemeIcon className="size-5" aria-hidden /></button>
    </>
  );
}

/** Desktop and tablet: one midnight rail carrying the brand down the whole side. */
function Rail() {
  const { t } = useSettings();
  return (
    <header className="on-midnight sticky top-0 z-30 hidden h-dvh w-22 shrink-0 flex-col items-stretch overflow-y-auto bg-midnight pb-3 text-white md:flex dark:border-r dark:border-line">
      <Link to="/" aria-label={`BUSPULSE, ${t.nav.home}`} className="grid h-20 shrink-0 place-items-center text-lime focus-visible:-outline-offset-4">
        <Mark className="size-11" />
      </Link>
      <nav aria-label={t.nav.main}>
        {useNavItems().map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className="relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-center text-xs font-semibold text-on-midnight before:absolute before:inset-y-3 before:left-0 before:w-1 hover:bg-white/8 hover:text-white focus-visible:-outline-offset-4 aria-[current=page]:text-white aria-[current=page]:before:bg-lime"
          >
            <Icon className="size-5.5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <div aria-hidden className="hidden min-h-0 flex-1 items-center justify-center [@media(min-height:47rem)]:flex">
        <Wordmark className="rotate-180 text-[1.75rem] leading-none text-white [writing-mode:vertical-rl]" />
      </div>
      <div className="mt-auto flex flex-col gap-1 px-2"><Preferences /></div>
    </header>
  );
}

function TopBar() {
  const { t } = useSettings();
  return (
    <header className="on-midnight z-30 flex h-14 shrink-0 items-center bg-midnight pr-1 pl-4 text-white md:hidden dark:border-b dark:border-line">
      <Link to="/" aria-label={`BUSPULSE, ${t.nav.home}`} className="mr-auto flex min-h-11 items-center gap-2">
        <Mark className="size-7 text-lime" />
        <Wordmark className="text-lg" />
      </Link>
      <Preferences />
    </header>
  );
}

/** Phones: within reach of the thumb. */
function Dock() {
  const { t } = useSettings();
  return (
    <nav aria-label={t.nav.main} className="on-midnight sticky bottom-0 z-30 shrink-0 bg-midnight pb-[env(safe-area-inset-bottom)] text-white md:hidden dark:border-t dark:border-line">
      <ul className="grid grid-cols-4">
        {useNavItems().map(({ to, label, Icon }) => (
          <li key={to}>
            <NavLink to={to} className="group flex h-15 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-on-midnight focus-visible:-outline-offset-4 aria-[current=page]:text-white">
              <span className="grid h-7 w-12 place-items-center rounded-sm group-aria-[current=page]:bg-lime group-aria-[current=page]:text-navy"><Icon className="size-5" aria-hidden /></span>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Footer({ isLarge }: { isLarge: boolean }) {
  const { t } = useSettings();
  const link = 'inline-flex min-h-9 min-w-9 items-center font-semibold text-white underline-offset-4 hover:underline';
  return (
    <footer className="on-midnight mt-auto bg-midnight text-on-midnight dark:border-t dark:border-line">
      <div className={`wrap ${isLarge ? 'pt-12 pb-8' : 'pt-8 pb-5'}`}>
        <div className="grid gap-x-12 gap-y-8 md:grid-cols-[1fr_auto]">
          <p className={`max-w-[56ch] ${isLarge ? 'text-lg text-white' : ''}`}>{t.footer.about}</p>
          <ul className="flex flex-wrap items-start gap-x-8">
            {useNavItems().map(({ to, label }) => <li key={to}><Link to={to} className={link}>{label}</Link></li>)}
            {MESSENGER_URL && <li><a href={MESSENGER_URL} target="_blank" rel="noreferrer" className={link}>Messenger</a></li>}
          </ul>
        </div>
        {isLarge && <Wordmark className="mt-10 -ml-[0.04em] block text-[clamp(2.7rem,11.5vw,9.5rem)] leading-[0.86] text-white" />}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-white/20 pt-3 text-sm">
          <p lang="en" className="font-semibold text-white">EVERY BUS. EVERY MOMENT.</p>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="inline-block py-1.5 underline underline-offset-4 hover:text-white">{t.footer.map}</a>
        </div>
      </div>
    </footer>
  );
}

export function Shell() {
  const { t } = useSettings();
  const { pathname } = useLocation();
  const isMapPage = pathname === '/live';
  return (
    <div className="flex">
      <a href="#content" className="sr-only z-50 bg-lime px-4 py-3 font-bold text-navy focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t.skip}</a>
      <Rail />
      <div className={`flex min-w-0 flex-1 flex-col ${isMapPage ? 'h-dvh' : 'min-h-dvh'}`}>
        <TopBar />
        <main id="content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading className="flex-1" />}><Outlet /></Suspense>
          </ErrorBoundary>
        </main>
        {!isMapPage && <Footer isLarge={pathname === '/'} />}
        <Dock />
      </div>
    </div>
  );
}
