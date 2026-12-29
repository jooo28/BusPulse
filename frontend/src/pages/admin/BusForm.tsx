import { useState, type FormEvent } from 'react';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Button, ErrorText, Field, SelectField } from '../../components/ui';
import { useSettings } from '../../lib/settings';
import type { AdminBus, AdminRoute, BusInput } from '../../lib/types';
import { focusFirstError, SLUG, toSlug, useAction } from './shared';

/** The same limits as the server's busFields in validation.js. */
const MAX_ALIASES = 20;
const MAX_ALIAS_LENGTH = 40;
const toAliases = (text: string) => text.split(/[,،]/).map((alias) => alias.trim()).filter(Boolean);

type Props = {
  bus: AdminBus | null;
  routes: AdminRoute[];
  onSubmit: (input: BusInput) => Promise<void>;
  onClose: () => void;
};

export function BusForm({ bus, routes, onSubmit, onClose }: Props) {
  const { t } = useSettings();
  const { error, code, isBusy, run } = useAction();
  const [name, setName] = useState(bus?.name ?? '');
  const [customId, setCustomId] = useState<string | null>(null);
  const [aliasText, setAliasText] = useState(bus?.aliases.join(', ') ?? '');
  const [wasSubmitted, setWasSubmitted] = useState(false);
  const id = bus?.id ?? customId ?? toSlug(name);
  const nameError = name.trim() ? undefined : t.form.required;
  const idError = bus || SLUG.test(id) ? undefined : t.form.slug;
  const aliases = toAliases(aliasText);
  const aliasError = aliases.length > MAX_ALIASES || aliases.some((alias) => alias.length > MAX_ALIAS_LENGTH) ? t.form.aliases : undefined;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setWasSubmitted(true);
    if (nameError || idError || aliasError) return focusFirstError(event.currentTarget);
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    void run(() =>
      onSubmit({
        id,
        name: name.trim(),
        plate: text('plate') || null,
        aliases,
        routeId: text('routeId') || null,
        trackingEnabled: form.has('trackingEnabled'),
      }),
    );
  };

  return (
    <Dialog title={bus ? t.admin.editBus : t.admin.addBus} onClose={onClose} isDrawer>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <div className="flex flex-col gap-5 px-5 py-5">
          <Field label={t.admin.name} hint={t.admin.nameHint} error={wasSubmitted ? nameError : undefined} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoFocus />
          {!bus && (
            <Field
              label={t.admin.id}
              hint={t.admin.idHint}
              error={wasSubmitted ? idError : undefined}
              value={id}
              onChange={(event) => setCustomId(event.target.value)}
              maxLength={40}
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          )}
          <Field label={t.admin.plate} isOptional name="plate" defaultValue={bus?.plate ?? ''} maxLength={40} />
          <SelectField label={t.admin.route} name="routeId" defaultValue={bus ? (bus.routeId ?? '') : routes.length === 1 ? routes[0]?.id : ''}>
            <option value="">{t.admin.noRoute}</option>
            {routes.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}
          </SelectField>
          <Field label={t.admin.aliases} isOptional hint={t.admin.aliasesHint} error={wasSubmitted ? aliasError : undefined} value={aliasText} onChange={(event) => setAliasText(event.target.value)} />
          <div className="border-t border-line pt-4">
            <label className="flex min-h-8 items-center gap-2.5 font-semibold">
              <input type="checkbox" name="trackingEnabled" defaultChecked={bus?.trackingEnabled ?? true} aria-describedby="tracking-hint" className="size-4.5 accent-cobalt" />
              {t.admin.tracking}
            </label>
            <p id="tracking-hint" className="pl-7 text-sm text-muted">{t.admin.trackingHint}</p>
          </div>
          {error && <ErrorText>{code === 'conflict' ? `${id}: ${error}` : error}</ErrorText>}
        </div>
        <DialogActions>
          <Button type="submit" variant="primary" busy={isBusy}>{bus ? t.admin.save : t.admin.addBus}</Button>
          <Button onClick={onClose}>{t.cancel}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
