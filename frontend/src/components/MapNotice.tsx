import { useSettings } from '../lib/settings';
import { Mark } from './brand';

export type TileState = 'loading' | 'ready' | 'failed';

/** Says plainly when streets are missing, so the map is not mistaken for an empty place. */
export function MapNotice({ state, onRetry }: { state: TileState; onRetry: () => void }) {
  const { t } = useSettings();
  if (state === 'ready') return null;
  if (state === 'loading') {
    return (
      <div role="status" className="pointer-events-none absolute inset-0 z-[300] grid place-items-center">
        <Mark isLoading className="size-14 text-line-strong" />
        <span className="sr-only">{t.map.tilesLoading}</span>
      </div>
    );
  }
  return (
    <div role="status" className="absolute inset-x-3 bottom-8 z-[1000] flex flex-wrap items-center gap-x-4 border-l-4 border-line-strong bg-surface px-3 py-1.5 text-sm shadow-lift md:right-auto md:max-w-md">
      <p className="flex-1 basis-40"><span className="font-semibold">{t.map.tilesFailed}</span> <span className="text-muted max-md:sr-only">{t.map.tilesFailedBody}</span></p>
      <button type="button" onClick={onRetry} className="min-h-9 font-semibold underline underline-offset-4">{t.retry}</button>
    </div>
  );
}
