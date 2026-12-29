import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { api } from './api';
import { useSettings } from './settings';
import type { Bus } from './types';

type Resource<T> = { data: T | null; error: Error | null; reload: () => void };

/**
 * Loads data and keeps the previous result on screen while reloading.
 * `load` must be stable (wrap it in useCallback); a new one triggers a reload.
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, refreshMs?: number): Resource<T> {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ data: T | null; error: Error | null }>({ data: null, error: null });
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setResult({ data, error: null }),
      (error: Error) => !controller.signal.aborted && setResult((previous) => ({ ...previous, error })),
    );
    return () => controller.abort();
  }, [load, version]);

  useEffect(() => {
    if (!refreshMs) return;
    const timer = setInterval(() => !document.hidden && reload(), refreshMs);
    return () => clearInterval(timer);
  }, [refreshMs, reload]);

  return { ...result, reload };
}

type Place = { key: string; name: string | null };

/** Place name for a bus. Asks again only after it has moved about 110 m. */
export function usePlaceName(bus: Bus | null) {
  const { lang } = useSettings();
  const [place, setPlace] = useState<Place | null>(null);
  const location = bus?.location;
  const key = bus && location ? `${bus.id}|${location.lat.toFixed(3)}|${location.lng.toFixed(3)}|${lang}` : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const id = key.split('|')[0] ?? '';
    api.place(id, lang, controller.signal).then(
      ({ name }) => setPlace({ key, name }),
      () => !controller.signal.aborted && setPlace({ key, name: null }),
    );
    return () => controller.abort();
  }, [key, lang]);

  return { name: place?.key === key ? (place?.name ?? null) : null, isLoading: key !== null && place?.key !== key };
}

export function usePageTitle(title: string) {
  const { t } = useSettings();
  useEffect(() => {
    document.title = title === t.appName ? title : `${title} | ${t.appName}`;
  }, [title, t.appName]);
}

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    useCallback(
      (onChange) => {
        const list = matchMedia(query);
        list.addEventListener('change', onChange);
        return () => list.removeEventListener('change', onChange);
      },
      [query],
    ),
    () => matchMedia(query).matches,
  );
}
