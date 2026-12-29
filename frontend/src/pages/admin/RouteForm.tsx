import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Button, ErrorText, Field, IconButton } from '../../components/ui';
import type { Messages } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import type { AdminRoute, RouteInput, Stop } from '../../lib/types';
import { focusFirstError, SLUG, toSlug, useAction } from './shared';

type Props = { route: AdminRoute | null; onSubmit: (input: RouteInput) => Promise<void>; onClose: () => void };
type StopDraft = { key: number; id: number | null; name: string; nameBn: string; lat: string; lng: string };

const toDraft = (stop: Stop, key: number): StopDraft => ({
  key, id: stop.id, name: stop.name, nameBn: stop.nameBn ?? '', lat: stop.lat?.toString() ?? '', lng: stop.lng?.toString() ?? '',
});
const toCoordinate = (text: string) => (text.trim() === '' ? null : Number(text));
const toStop = (draft: StopDraft): RouteInput['stops'][number] => ({
  id: draft.id, name: draft.name.trim(), nameBn: draft.nameBn.trim() || null, lat: toCoordinate(draft.lat), lng: toCoordinate(draft.lng),
});
const isWithin = (value: number | null, limit: number) => value === null || Math.abs(value) <= limit;

function stopErrors(draft: StopDraft, t: Messages) {
  const { name, lat, lng } = toStop(draft);
  return {
    name: name ? undefined : t.form.required,
    lat: isWithin(lat, 90) ? (lat === null && lng !== null ? t.form.pair : undefined) : t.form.latitude,
    lng: isWithin(lng, 180) ? (lng === null && lat !== null ? t.form.pair : undefined) : t.form.longitude,
  };
}

export function RouteForm({ route, onSubmit, onClose }: Props) {
  const { t, format } = useSettings();
  const { error, code, isBusy, run } = useAction();
  const [name, setName] = useState(route?.name ?? '');
  const [origin, setOrigin] = useState(route?.origin ?? '');
  const [destination, setDestination] = useState(route?.destination ?? '');
  const [customId, setCustomId] = useState<string | null>(null);
  const [stops, setStops] = useState(() => (route?.stops ?? []).map(toDraft));
  const [wasSubmitted, setWasSubmitted] = useState(false);
  const nextKey = useRef(stops.length);
  const id = route?.id ?? customId ?? toSlug(name);

  const required = (text: string) => (text.trim() ? undefined : t.form.required);
  const errors = {
    name: required(name),
    id: route || SLUG.test(id) ? undefined : t.form.slug,
    origin: required(origin),
    destination: required(destination),
  };
  const errorsByStop = stops.map((stop) => stopErrors(stop, t));
  const isValid = [errors, ...errorsByStop].every((group) => Object.values(group).every((message) => !message));
  const shown = (message: string | undefined) => (wasSubmitted ? message : undefined);

  const change = (key: number, patch: Partial<StopDraft>) =>
    setStops((current) => current.map((stop) => (stop.key === key ? { ...stop, ...patch } : stop)));
  const add = () => {
    const key = nextKey.current;
    nextKey.current += 1;
    setStops((current) => [...current, { key, id: null, name: '', nameBn: '', lat: '', lng: '' }]);
  };

  const move = (index: number, by: 1 | -1) =>
    setStops((current) => {
      const next = [...current];
      next.splice(index + by, 0, ...next.splice(index, 1));
      return next;
    });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setWasSubmitted(true);
    if (!isValid) return focusFirstError(event.currentTarget);
    const nameBn = String(new FormData(event.currentTarget).get('nameBn') ?? '').trim() || null;
    void run(() =>
      onSubmit({ id, name: name.trim(), nameBn, origin: origin.trim(), destination: destination.trim(), stops: stops.map(toStop) }),
    );
  };

  return (
    <Dialog title={route ? t.admin.editRoute : t.admin.addRoute} onClose={onClose} isDrawer>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <div className="flex flex-col gap-5 px-5 py-5">
          <Field label={t.admin.name} hint={t.admin.routeNameHint} error={shown(errors.name)} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoFocus />
          <Field label={t.admin.nameBn} isOptional name="nameBn" defaultValue={route?.nameBn ?? ''} maxLength={80} />
          {!route && <Field label={t.admin.id} hint={t.admin.idHint} error={shown(errors.id)} value={id} onChange={(event) => setCustomId(event.target.value)} maxLength={40} autoCapitalize="none" spellCheck={false} required />}
          <div className="grid grid-cols-2 gap-4">
            <Field label={t.admin.origin} error={shown(errors.origin)} value={origin} onChange={(event) => setOrigin(event.target.value)} maxLength={80} required />
            <Field label={t.admin.destination} error={shown(errors.destination)} value={destination} onChange={(event) => setDestination(event.target.value)} maxLength={80} required />
          </div>
          <fieldset className="min-w-0 border-t border-line pt-4">
            <legend className="float-left mb-1 w-full text-lg font-semibold">{t.admin.stops}</legend>
            <p className="clear-both mb-2 text-sm text-muted">{t.admin.stopsHint}</p>
            <ol className="divide-y divide-line">
              {stops.map((stop, index) => (
                <li key={stop.key} className="py-4">
                  <div className="mb-1 flex items-center justify-between">
                    <h3 className="mr-auto text-base">
                      {t.admin.stopNumber(format.number(index + 1))}
                      {(index === 0 || index === stops.length - 1) && <span className="ml-2 text-sm font-normal text-muted">{index === 0 ? t.map.start : t.map.end}</span>}
                    </h3>
                    <IconButton label={`${t.admin.moveUp}: ${stop.name || index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp className="size-4.5" aria-hidden /></IconButton>
                    <IconButton label={`${t.admin.moveDown}: ${stop.name || index + 1}`} disabled={index === stops.length - 1} onClick={() => move(index, 1)}><ArrowDown className="size-4.5" aria-hidden /></IconButton>
                    <IconButton label={`${t.admin.removeStop}: ${stop.name || index + 1}`} onClick={() => setStops((current) => current.filter((item) => item.key !== stop.key))}><X className="size-4.5" aria-hidden /></IconButton>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Field className="max-sm:col-span-2" label={t.admin.stopName} error={shown(errorsByStop[index]?.name)} value={stop.name} onChange={(event) => change(stop.key, { name: event.target.value })} maxLength={80} required />
                    <Field className="max-sm:col-span-2" label={t.admin.stopNameBn} value={stop.nameBn} onChange={(event) => change(stop.key, { nameBn: event.target.value })} maxLength={80} />
                    <Field label={t.admin.lat} type="number" step="any" inputMode="decimal" error={shown(errorsByStop[index]?.lat)} value={stop.lat} onChange={(event) => change(stop.key, { lat: event.target.value })} />
                    <Field label={t.admin.lng} type="number" step="any" inputMode="decimal" error={shown(errorsByStop[index]?.lng)} value={stop.lng} onChange={(event) => change(stop.key, { lng: event.target.value })} />
                  </div>
                </li>
              ))}
            </ol>
            <Button className="mt-2" onClick={add}><Plus className="size-4.5" aria-hidden />{t.admin.addStop}</Button>
          </fieldset>
          {error && <ErrorText>{code === 'conflict' ? `${id}: ${error}` : error}</ErrorText>}
        </div>
        <DialogActions>
          <Button type="submit" variant="primary" busy={isBusy}>{route ? t.admin.save : t.admin.addRoute}</Button>
          <Button onClick={onClose}>{t.cancel}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
