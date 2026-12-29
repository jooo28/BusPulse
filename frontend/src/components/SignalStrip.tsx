import { useSettings } from '../lib/settings';
import type { Activity } from '../lib/types';

/** One bar for each minute in which the bus was heard from; a tick where it was silent. */
export function SignalStrip({ activity, busId, className = '' }: { activity: Activity | null; busId: string; className?: string }) {
  const { t, format } = useSettings();
  if (!activity) return <span className={`block h-7 ${className}`} />;
  const heard = new Map(activity.buses[busId]?.map((minute) => [minute.age, minute]));
  const ages = Array.from({ length: activity.minutes }, (_, index) => activity.minutes - 1 - index);
  return (
    <svg
      viewBox={`0 0 ${activity.minutes * 4} 28`}
      preserveAspectRatio="none"
      role="img"
      aria-label={t.operations.heard(format.number(heard.size), format.number(activity.minutes))}
      className={`block h-7 w-full ${className}`}
    >
      {ages.map((age, index) => {
        const minute = heard.get(age);
        return (
          <g key={age}>
            <title>{`${age === 0 ? t.justNow : t.operations.minutesAgo(format.number(age))}: ${minute ? t.operations.updates(format.number(minute.updates)) : t.operations.silent}`}</title>
            <rect x={index * 4} width="4" height="28" fill="transparent" />
            <rect x={index * 4} width="2.6" y={minute ? 2 : 24} height={minute ? 24 : 2} className={minute ? 'fill-cobalt' : 'fill-line-strong'} />
          </g>
        );
      })}
    </svg>
  );
}
