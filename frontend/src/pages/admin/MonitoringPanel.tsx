import { CircleAlert, CircleCheck } from 'lucide-react';
import { useCallback, type ReactNode } from 'react';
import { ErrorText, Loading } from '../../components/ui';
import type { AdminApi } from '../../lib/api';
import { useResource } from '../../lib/hooks';
import { useSettings } from '../../lib/settings';
import { errorText } from './shared';

const REFRESH_MS = 10_000;

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[18rem_1fr]">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold break-words">
        {children}
        {hint && <span className="mt-1 block max-w-prose text-sm font-normal text-muted">{hint}</span>}
      </dd>
    </div>
  );
}

function Setting({ isSet, variable }: { isSet: boolean; variable: string }) {
  const { t } = useSettings();
  return isSet ? (
    <span className="inline-flex items-center gap-2 text-ink"><CircleCheck className="size-5" aria-hidden />{t.admin.set}</span>
  ) : (
    <span className="inline-flex items-center gap-2 text-late"><CircleAlert className="size-5" aria-hidden />{t.admin.unset(variable)}</span>
  );
}

export function MonitoringPanel({ admin }: { admin: AdminApi }) {
  const { t, format } = useSettings();
  const load = useCallback((signal: AbortSignal) => admin.monitoring(signal), [admin]);
  const { data, error } = useResource(load, REFRESH_MS);
  if (error && !data) return <ErrorText>{errorText(t, error)}</ErrorText>;
  if (!data) return <Loading />;
  const { messenger, database } = data;
  return (
    <section>
      <h2 className="mb-3 text-xl">{t.admin.server}</h2>
      <dl className="divide-y divide-line border-t-2 border-b border-t-ink border-b-line">
        <Row label={t.admin.uptime}>{format.duration(data.uptimeSeconds)}</Row>
        <Row label={t.admin.database} hint={database.kind === 'embedded' ? t.admin.embedded : undefined}>{t.admin.databaseOk(format.number(database.latencyMs, 1))}</Row>
        <Row label={t.admin.viewers}>{format.number(data.liveViewers)}</Row>
        <Row label={t.admin.accepted}>{format.number(data.gpsAccepted)}</Row>
        <Row label={t.admin.rejected}>{format.number(data.gpsRejected)}</Row>
        <Row label={t.admin.yourIp} hint={t.admin.yourIpHint}>{data.yourIp}</Row>
      </dl>
      <h2 className="mt-10 mb-3 text-xl">{t.admin.messenger}</h2>
      <dl className="divide-y divide-line border-t-2 border-b border-t-ink border-b-line">
        <Row label={t.admin.verify}><Setting isSet={messenger.canVerifyWebhook} variable="VERIFY_TOKEN" /></Row>
        <Row label={t.admin.reply}><Setting isSet={messenger.canReply} variable="PAGE_ACCESS_TOKEN" /></Row>
        <Row label={t.admin.signature}><Setting isSet={messenger.checksSignatures} variable="APP_SECRET" /></Row>
      </dl>
    </section>
  );
}
