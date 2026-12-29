const MAX_QUICK_REPLIES = 13;
const MAX_TITLE_LENGTH = 20;
const STATUS_ICON = { online: '🟢', stale: '🟡', offline: '⚪', waiting: '⚪' };

const TEXT = {
  en: {
    here: (name) => `🚌 ${name} is here:`,
    lastSeen: (name) => `🚌 ${name} was last seen here:`,
    speed: (value) => `🚀 Speed: ${value} km/h`,
    updated: (time) => `🕐 Updated: ${time}`,
    old: (age) => `⚠️ This location is ${age} old. The bus has probably moved.`,
    noLocation: (name) => `⚠️ No location data yet for ${name}. The driver's phone has not sent one.`,
    noBuses: '⚠️ No buses are being tracked right now.',
    choose: '🚌 Which bus? Tap one, or type its name.',
    more: (count) => `➕ ${count} more not shown. Type a bus name to find it.`,
    track: (url) => `🗺️ Live map: ${url}`,
    help: '🚌 BUSPULSE\nEVERY BUS. EVERY MOMENT.\n\nType "location" to see where the bus is, or type a bus name.\nবাসের অবস্থান জানতে "লোকেশন" লিখুন।',
    error: '⚠️ I could not get the bus location. Please try again in a minute.',
    status: { online: 'live', stale: 'signal delayed', offline: 'offline', waiting: 'no location yet' },
  },
  bn: {
    here: (name) => `🚌 ${name} এখন এখানে:`,
    lastSeen: (name) => `🚌 ${name} শেষ দেখা গেছে এখানে:`,
    speed: (value) => `🚀 গতি: ${value} কিমি/ঘণ্টা`,
    updated: (time) => `🕐 আপডেট: ${time}`,
    old: (age) => `⚠️ এই লোকেশন ${age} আগের। বাসটি সম্ভবত এগিয়ে গেছে।`,
    noLocation: (name) => `⚠️ ${name}-এর কোনো লোকেশন এখনো পাওয়া যায়নি।`,
    noBuses: '⚠️ এই মুহূর্তে কোনো বাস ট্র্যাক করা হচ্ছে না।',
    choose: '🚌 কোন বাস? নিচে চাপুন অথবা বাসের নাম লিখুন।',
    more: (count) => `➕ আরও ${count}টি বাস আছে। খুঁজতে বাসের নাম লিখুন।`,
    track: (url) => `🗺️ লাইভ ম্যাপ: ${url}`,
    help: '🚌 BUSPULSE\nEVERY BUS. EVERY MOMENT.\n\nবাস কোথায় আছে জানতে "লোকেশন" অথবা বাসের নাম লিখুন।\nType "location" to see where the bus is.',
    error: '⚠️ বাসের লোকেশন আনা যায়নি। এক মিনিট পর আবার চেষ্টা করুন।',
    status: { online: 'লাইভ', stale: 'সিগন্যাল দেরিতে', offline: 'অফলাইন', waiting: 'লোকেশন নেই' },
  },
};

const locale = (lang) => (lang === 'bn' ? 'bn-BD' : 'en-US');

function formatAge(ms, lang) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const [value, unit] =
    minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.round(minutes / 60), 'hour'] : [Math.round(minutes / 1440), 'day'];
  return new Intl.NumberFormat(locale(lang), { style: 'unit', unit, unitDisplay: 'long' }).format(value);
}

function formatTime(date, lang, timeZone) {
  const isToday = date.toLocaleDateString('en', { timeZone }) === new Date().toLocaleDateString('en', { timeZone });
  return date.toLocaleString(locale(lang), {
    timeZone, hour: 'numeric', minute: '2-digit', ...(!isToday && { day: 'numeric', month: 'short' }),
  });
}

const truncate = (text) => {
  const characters = [...text];
  return characters.length <= MAX_TITLE_LENGTH ? text : `${characters.slice(0, MAX_TITLE_LENGTH - 1).join('')}…`;
};

export const helpReply = (lang) => ({ text: TEXT[lang].help });
export const errorReply = (lang) => ({ text: TEXT[lang].error });

export function listReply(buses, lang, statusOf) {
  const t = TEXT[lang];
  if (buses.length === 0) return { text: t.noBuses };
  const shown = buses.slice(0, MAX_QUICK_REPLIES);
  const lines = shown.map((bus) => `${STATUS_ICON[statusOf(bus)]} ${bus.name} (${t.status[statusOf(bus)]})`);
  const hidden = buses.length - shown.length;
  if (hidden > 0) lines.push('', t.more(new Intl.NumberFormat(locale(lang)).format(hidden)));
  return {
    text: [t.choose, '', ...lines].join('\n'),
    quick_replies: shown.map((bus) => ({
      content_type: 'text', title: truncate(bus.name), payload: `BUS:${lang}:${bus.id}`,
    })),
  };
}

export function busReply({ bus, status, place, trackingUrl, lang, timeZone }) {
  const t = TEXT[lang];
  const link = trackingUrl ? ['', t.track(trackingUrl)] : [];
  if (status === 'waiting') return { text: [t.noLocation(bus.name), ...link].join('\n') };

  const isLive = status === 'online';
  const where = place ?? `Lat: ${bus.last_lat.toFixed(5)}, Lng: ${bus.last_lng.toFixed(5)}`;
  const speed = new Intl.NumberFormat(locale(lang)).format(Math.round(bus.last_speed_kmh ?? 0));
  const lines = [isLive ? t.here(bus.name) : t.lastSeen(bus.name), `📍 ${where}`, ''];
  if (isLive && bus.last_speed_kmh !== null) lines.push(t.speed(speed));
  lines.push(t.updated(formatTime(bus.last_recorded_at, lang, timeZone)));
  if (!isLive) lines.push('', t.old(formatAge(Date.now() - bus.last_recorded_at.getTime(), lang)));
  return { text: [...lines, ...link].join('\n') };
}
