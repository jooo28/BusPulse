const MAX_QUEUED = 8;
const TIMEOUT_MS = 5000;
const BACKOFF_MS = 60_000;

const firstOf = (address, keys) => keys.map((key) => address[key]).find(Boolean);

export function formatPlace(address) {
  if (!address) return null;
  const parts = [
    firstOf(address, ['village', 'suburb', 'neighbourhood', 'hamlet', 'road']),
    firstOf(address, ['town', 'city', 'county']),
    firstOf(address, ['state_district', 'state']),
  ].filter(Boolean);
  return parts.length > 0 ? [...new Set(parts)].join(', ') : null;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reverse geocoding within the Nominatim usage policy: at most one request per
 * interval for the whole server, an identifying User-Agent, and results cached
 * in the database per ~110 m cell. Lookups happen only when somebody asks.
 */
export function createGeocoder({ config, places, logger }) {
  const inFlight = new Map();
  let queue = Promise.resolve();
  let queued = 0;
  let pausedUntil = 0;

  async function request(lat, lng, lang) {
    const query = new URLSearchParams({
      lat, lon: lng, format: 'jsonv2', zoom: '16', 'accept-language': lang === 'bn' ? 'bn,en' : 'en',
    });
    const response = await fetch(`${config.NOMINATIM_URL}/reverse?${query}`, {
      headers: { 'User-Agent': config.NOMINATIM_USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
    return formatPlace((await response.json()).address);
  }

  function enqueue(work) {
    queued += 1;
    const result = queue.then(work);
    queue = result
      .catch(() => {})
      .then(() => {
        queued -= 1;
        return wait(config.NOMINATIM_INTERVAL_MS);
      });
    return result;
  }

  async function lookUp(cell, lat, lng, lang) {
    const cached = await places.find(cell, lang);
    if (cached) return cached.name;
    if (queued >= MAX_QUEUED || Date.now() < pausedUntil) return null;
    const name = await enqueue(() => request(lat, lng, lang));
    await places.save(cell, lang, name);
    return name;
  }

  return {
    /** Returns a readable place name, or null when none is available. */
    async placeName({ lat, lng }, lang) {
      const cell = `${lat.toFixed(3)},${lng.toFixed(3)}`;
      const key = `${cell}|${lang}`;
      if (!inFlight.has(key)) {
        const lookup = lookUp(cell, lat, lng, lang)
          .catch((error) => {
            // Refused or unreachable: stop asking for a while instead of piling on.
            pausedUntil = Date.now() + BACKOFF_MS;
            logger.warn({ err: error }, 'place name lookup failed');
            return null;
          })
          .finally(() => inFlight.delete(key));
        inFlight.set(key, lookup);
      }
      return inFlight.get(key);
    },
  };
}
