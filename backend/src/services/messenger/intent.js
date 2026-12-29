const BENGALI = /[\u0980-\u09FF]/;
const BENGALI_ZERO = 0x09e6;

// English words match whole tokens, so "business" is not "bus". Bengali nouns
// take suffixes (বাসের, বাসটা), so those match from the start of a token.
const LOCATION_WORDS = new Set([
  'location', 'locations', 'where', 'wheres', 'bus', 'track', 'tracking', 'live', 'gps', 'map',
  'kothay', 'kothai', 'kothae', 'koi', 'obosthan',
]);
const LOCATION_STEMS = ['কোথা', 'লোকেশন', 'বাস', 'অবস্থান', 'ট্র্যাক', 'ম্যাপ'];
const NOT_LOCATION_STEMS = ['বাসা', 'বাসন', 'বাসি']; // home, dishes, stale
const EXACT_BENGALI = new Set(['কই']);

const LIST_WORDS = new Set(['list', 'all', 'buses', 'সব', 'সকল']);
const LIST_STEMS = ['তালিকা', 'লিস্ট'];
const HELP_WORDS = new Set(['help', 'hi', 'hello', 'hey', 'start', 'menu', 'হাই', 'হেল্প']);
const HELP_STEMS = ['হ্যালো', 'সাহায্য', 'সালাম', 'আসসালাম'];
const FILLER = new Set([
  'the', 'is', 'my', 'a', 'of', 'now', 'please', 'show', 'me', 'what', 's', 'at', 'in', 'for', 'to', 'can', 'you', 'i',
  'এখন', 'আমার', 'আমাদের', 'এর', 'টা', 'আছে', 'আছেন', 'দেখান', 'বলুন', 'প্লিজ', 'নম্বর', 'নং', 'number', 'no',
]);

/** NFKC also unifies the two ways keyboards encode য়, as in কোথায়. */
export function normalizeText(text) {
  return String(text)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - BENGALI_ZERO))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

export const detectLanguage = (text) => (BENGALI.test(text) ? 'bn' : 'en');

const hasStem = (token, stems) => stems.some((stem) => token.startsWith(normalizeText(stem)));
const isLocationWord = (token) =>
  LOCATION_WORDS.has(token) ||
  EXACT_BENGALI.has(token) ||
  (hasStem(token, LOCATION_STEMS) && !hasStem(token, NOT_LOCATION_STEMS));
const isListWord = (token) => LIST_WORDS.has(token) || hasStem(token, LIST_STEMS);
const isHelpWord = (token) => HELP_WORDS.has(token) || hasStem(token, HELP_STEMS);

const labelsOf = (bus) =>
  [bus.id, bus.name, bus.plate, ...bus.aliases].filter(Boolean).map(normalizeText).filter(Boolean);

function mentions(message, label) {
  const start = ` ${message} `.indexOf(` ${label}`);
  if (start === -1) return false;
  const rest = ` ${message} `.slice(start + label.length + 1);
  return BENGALI.test(label.at(-1)) ? /^[\u0980-\u09FF]*\s/.test(rest) : rest.startsWith(' ');
}

function bestLabelMatches(message, buses) {
  const scored = buses.map((bus) => ({
    bus,
    length: Math.max(0, ...labelsOf(bus).filter((label) => mentions(message, label)).map((label) => label.length)),
  }));
  const longest = Math.max(0, ...scored.map((item) => item.length));
  return longest === 0 ? [] : scored.filter((item) => item.length === longest).map((item) => item.bus);
}

function partialMatches(tokens, buses) {
  const wanted = tokens.filter(
    (token) => !isLocationWord(token) && !isListWord(token) && !isHelpWord(token) && !FILLER.has(token),
  );
  if (wanted.length === 0) return [];
  return buses.filter((bus) => {
    const route = [bus.route_name, bus.route_name_bn, bus.route_origin, bus.route_destination].filter(Boolean);
    const known = new Set([...labelsOf(bus), ...route.map(normalizeText)].flatMap((label) => label.split(' ')));
    return wanted.every((token) => known.has(token));
  });
}

/** Works out what a passenger wants: one bus, a choice of buses, or help. */
export function interpretMessage(text, buses) {
  const message = normalizeText(text);
  const tokens = message.split(' ').filter(Boolean);
  const named = bestLabelMatches(message, buses);
  const matches = named.length > 0 ? named : partialMatches(tokens, buses);

  if (matches.length === 1) return { type: 'bus', bus: matches[0] };
  if (matches.length > 1) return { type: 'list', buses: matches };
  if (tokens.some(isListWord)) return { type: 'list', buses };
  if (tokens.some(isLocationWord)) {
    return buses.length === 1 ? { type: 'bus', bus: buses[0] } : { type: 'list', buses };
  }
  return { type: 'help' };
}
