import { Router } from 'express';
import { HttpError, notFound } from '../errors.js';
import { presentBus, presentRoute, trackingStatus } from '../services/presenter.js';
import { activityQuerySchema, historyQuerySchema, parse, placeQuerySchema } from '../validation.js';

const DAY_MS = 86_400_000;
const RECENT_UPDATES = 12;

export function createPublicRouter({ config, buses, routes, positions, tracking, geocoder, feed, limits }) {
  const router = Router();
  router.use(limits.public);

  const findVisibleBus = async (id) => {
    const row = await buses.find(id);
    if (!row?.tracking_enabled) throw notFound('Bus');
    return row;
  };

  router.get('/buses', async (req, res) => res.json(await tracking.snapshot()));

  router.get('/buses/:id', async (req, res) => {
    res.json(presentBus(await findVisibleBus(req.params.id), config));
  });

  router.get('/buses/:id/history', async (req, res) => {
    const { minutes } = parse(historyQuerySchema, req.query);
    const { id } = await findVisibleBus(req.params.id);
    const rows = await positions.history(id, new Date(Date.now() - minutes * 60_000));
    res.json({
      points: rows.map((row) => ({
        lat: row.lat, lng: row.lng, speedKmh: row.speed_kmh, recordedAt: row.recorded_at.toISOString(),
      })),
    });
  });

  router.get('/buses/:id/place', async (req, res) => {
    const { lang } = parse(placeQuerySchema, req.query);
    const row = await findVisibleBus(req.params.id);
    const name = row.last_recorded_at
      ? await geocoder.placeName({ lat: row.last_lat, lng: row.last_lng }, lang)
      : null;
    res.json({ name });
  });

  router.get('/routes', async (req, res) => res.json({ routes: (await routes.list()).map(presentRoute) }));

  router.get('/overview', async (req, res) => {
    const [rows, recent, updatesLast24h] = await Promise.all([
      buses.list(),
      positions.recent(RECENT_UPDATES),
      positions.countSince(new Date(Date.now() - DAY_MS)),
    ]);
    const counts = { total: rows.length, online: 0, stale: 0, offline: 0, waiting: 0 };
    rows.forEach((row) => (counts[trackingStatus(row, config)] += 1));
    res.json({
      counts,
      updatesLast24h,
      recent: recent.map((row) => ({
        busId: row.bus_id, busName: row.name, lat: row.lat, lng: row.lng,
        speedKmh: row.speed_kmh, recordedAt: row.recorded_at.toISOString(),
      })),
    });
  });

  /** When each bus was heard from, minute by minute: the signal strips of the web app. */
  router.get('/activity', async (req, res) => {
    const { minutes } = parse(activityQuerySchema, req.query);
    const now = new Date();
    const byBus = {};
    for (const row of await positions.activity(now, minutes)) {
      (byBus[row.bus_id] ??= []).push({
        age: row.age, updates: row.updates, speedKmh: row.speed_kmh === null ? null : Math.round(row.speed_kmh * 10) / 10,
      });
    }
    res.json({ endsAt: now.toISOString(), minutes, buses: byBus });
  });

  router.get('/stream', async (req, res) => {
    if (feed.isFull) throw new HttpError(503, 'stream_full', 'Too many live connections; use polling instead');
    feed.subscribe(res, await tracking.snapshot());
  });

  // Original single-bus endpoint. Keeps its shape; ?bus= selects a bus.
  router.get('/location', async (req, res) => {
    const row =
      typeof req.query.bus === 'string' ? await findVisibleBus(req.query.bus) : await buses.mostRecentlySeen();
    res.json({
      lat: row?.last_lat ?? null,
      lng: row?.last_lng ?? null,
      speed: row?.last_speed_kmh ?? 0,
      timestamp: row?.last_recorded_at?.toISOString() ?? null,
      bus: row && { id: row.id, name: row.name },
      status: row ? trackingStatus(row, config) : 'waiting',
    });
  });

  return router;
}
