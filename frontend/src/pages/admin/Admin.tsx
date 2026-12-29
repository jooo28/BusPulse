import { LogOut } from 'lucide-react';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { Mark } from '../../components/brand';
import { Button, ErrorText, Field } from '../../components/ui';
import { api, createAdminApi, type AdminApi } from '../../lib/api';
import { usePageTitle } from '../../lib/hooks';
import { useSettings } from '../../lib/settings';
import { BusesPanel } from './BusesPanel';
import { MonitoringPanel } from './MonitoringPanel';
import { RoutesPanel } from './RoutesPanel';
import { useAction } from './shared';

const TOKEN_KEY = 'admin-token';
const TABS = ['buses', 'routes', 'monitoring'] as const;

function SignIn({ onSignedIn }: { onSignedIn: (token: string) => void }) {
  const { t } = useSettings();
  const { error, isBusy, run } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const { token } = await api.signIn(String(form.get('username')), String(form.get('password')));
      onSignedIn(token);
    });
  };

  return (
    <div className="grid flex-1 bg-surface lg:grid-cols-2">
      <div className="on-midnight flex flex-col justify-between gap-10 bg-midnight px-[clamp(1rem,5vw,4rem)] py-8 text-white max-lg:hidden lg:py-16">
        <Mark className="size-20 text-lime" />
        <p lang="en" className="display text-[clamp(2.5rem,4.6vw,4.5rem)] leading-[0.95]"><span className="block">EVERY BUS.</span> <span className="block">EVERY MOMENT.</span></p>
      </div>
      <form onSubmit={submit} className="m-auto flex w-full max-w-md flex-col gap-5 px-4 py-14 sm:px-6">
        <div>
          <h1 className="text-2xl">{t.admin.signIn}</h1>
          <p className="mt-2 text-muted">{t.admin.signInBody}</p>
        </div>
        <Field label={t.admin.username} name="username" autoComplete="username" autoCapitalize="none" required />
        <Field label={t.admin.password} name="password" type="password" autoComplete="current-password" required />
        {error && <ErrorText>{error}</ErrorText>}
        <Button type="submit" variant="primary" busy={isBusy} className="min-h-12">{t.admin.signInAction}</Button>
      </form>
    </div>
  );
}

function Panels({ admin, onSignOut }: { admin: AdminApi; onSignOut: () => void }) {
  const { t } = useSettings();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((name) => name === params.get('tab')) ?? 'buses';
  return (
    <div className="wrap grid flex-1 content-start gap-x-12 gap-y-6 pt-8 pb-16 sm:pt-12 lg:grid-cols-[13rem_1fr]">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 lg:sticky lg:top-12 lg:flex-col lg:items-stretch lg:self-start">
        <h1 className="text-3xl">{t.admin.title}</h1>
        <nav aria-label={t.admin.title} className="flex max-lg:order-last max-lg:w-full max-lg:gap-1.5 lg:flex-col">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              aria-current={tab === name ? 'page' : undefined}
              onClick={() => setParams({ tab: name }, { replace: true })}
              className="min-h-11 px-3 text-left font-semibold text-muted hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-surface max-lg:flex-1 max-lg:bg-sunken max-lg:text-center lg:border-t lg:border-line"
            >
              {t.admin[name]}
            </button>
          ))}
        </nav>
        <Button onClick={onSignOut} className="lg:mt-2"><LogOut className="size-4.5" aria-hidden />{t.admin.signOut}</Button>
      </div>
      <div className="min-w-0">
        {tab === 'buses' && <BusesPanel admin={admin} />}
        {tab === 'routes' && <RoutesPanel admin={admin} />}
        {tab === 'monitoring' && <MonitoringPanel admin={admin} />}
      </div>
    </div>
  );
}

export default function Admin() {
  const { t } = useSettings();
  usePageTitle(t.admin.title);
  // sessionStorage: the session ends with the tab and works across domains,
  // where a cookie from the API's domain would be blocked as third-party.
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const signIn = (value: string) => {
    sessionStorage.setItem(TOKEN_KEY, value);
    setToken(value);
  };
  const clear = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, []);
  const admin = useMemo(() => (token ? createAdminApi(token, clear) : null), [token, clear]);

  if (!admin) return <SignIn onSignedIn={signIn} />;
  return <Panels admin={admin} onSignOut={() => void admin.signOut().catch(() => {}).finally(clear)} />;
}
