import type { Language, Messages } from './i18n';

const LOCALES: Record<Language, string> = { en: 'en-US', bn: 'bn-BD' };
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

export type Formatter = ReturnType<typeof createFormatter>;

const splitDuration = (seconds: number): [number, 'second' | 'minute' | 'hour' | 'day'] => {
  if (seconds < MINUTE) return [Math.floor(seconds), 'second'];
  if (seconds < HOUR) return [Math.floor(seconds / MINUTE), 'minute'];
  if (seconds < DAY) return [Math.floor(seconds / HOUR), 'hour'];
  return [Math.floor(seconds / DAY), 'day'];
};

export function createFormatter(lang: Language, t: Messages) {
  const locale = LOCALES[lang];
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
  const clockFormat = new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit', second: '2-digit', ...(lang === 'bn' && { dayPeriod: 'short' }),
  });
  /** Bus times are always Bangladesh time, wherever the reader is. */
  const clock = (iso: string) => {
    if (lang === 'en') return clockFormat.format(new Date(iso));
    // Bangla puts the part of the day first: সকাল ১০:৩০:১৬.
    const parts = clockFormat.formatToParts(new Date(iso));
    const time = parts.filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim();
    const period = parts.find((part) => part.type === 'dayPeriod')?.value.replace('রাত্রি', 'রাত') ?? '';
    return `${period} ${time}`.trim();
  };
  const dayAndMonth = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short' });
  return {
    number,
    ago(iso: string, now: number) {
      const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
      if (seconds < 10) return t.justNow;
      const [value, unit] = splitDuration(seconds);
      // The browser's Bangla says "পূর্বে" for seconds but "আগে" for the rest.
      return relative.format(-value, unit).replace('পূর্বে', 'আগে');
    },
    duration(seconds: number) {
      const [value, unit] = splitDuration(seconds);
      return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(value);
    },
    clock,
    /** Hour and minute, for chart axes. */
    time: (iso: string) => clock(iso).replace(/[:.][\d০-৯]+(?=$| [AP]M$)/, ''),
    /** The clock time, with the date in front when it was not today. */
    moment(iso: string, now: number) {
      const day = dayAndMonth(iso);
      return day === dayAndMonth(new Date(now).toISOString()) ? clock(iso) : `${day}, ${clock(iso)}`;
    },
    /** Road distances: metres when close, one decimal under 10 km, then whole kilometres. */
    distance(metres: number, isPrecise = metres < 10_000) {
      if (metres < 1000) return `${number(Math.round(metres / 50) * 50)} ${t.units.m}`;
      return `${number(metres / 1000, isPrecise ? 1 : 0)} ${t.units.km}`;
    },
    speed: (kmh: number) => `${number(kmh)} ${t.speedUnit}`,
    percent: (value: number) => new Intl.NumberFormat(locale, { style: 'percent' }).format(value / 100),
    coordinates: (lat: number, lng: number) =>
      `${new Intl.NumberFormat(locale, { minimumFractionDigits: 5, maximumFractionDigits: 5 }).format(lat)}, ${new Intl.NumberFormat(locale, { minimumFractionDigits: 5, maximumFractionDigits: 5 }).format(lng)}`,
  };
}
