import { Router } from 'express';
import { HttpError, notFound } from '../errors.js';
import { createDeviceKey, createSessionToken, credentialTag, safeEqual, sha256 } from '../keys.js';
import { presentAdminBus, presentAdminRoute } from '../services/presenter.js';
import {
  busCreateSchema, busUpdateSchema, loginSchema, parse, routeCreateSchema, routeUpdateSchema,
} from '../validation.js';

const bearerToken = (req) => /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];

export function createAdminRouter({ config, db, buses, routes, roads, sessions, tracking, feed, limits, stats, logger }) {
  const router = Router();
  const isConfigured = Boolean(config.ADMIN_PASSWORD);
  const tag = isConfigured ? credentialTag(config.ADMIN_USERNAME, config.ADMIN_PASSWORD) : null;

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/login', limits.login, async (req, res) => {
    if (!isConfigured) {
      throw new HttpError(503, 'admin_disabled', 'Set ADMIN_PASSWORD on the server to enable the admin panel');
    }
    const { username, password } = parse(loginSchema, req.body);
    const usernameMatches = safeEqual(username, config.ADMIN_USERNAME);
    const passwordMatches = safeEqual(password, config.ADMIN_PASSWORD);
    if (!usernameMatches || !passwordMatches) {
      logger.warn({ ip: req.ip }, 'admin sign-in rejected');
      throw new HttpError(401, 'invalid_credentials', 'Wrong username or password');
    }
    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + config.ADMIN_SESSION_HOURS * 3_600_000);
    await sessions.create({ tokenHash: sha256(token), username, credentialTag: tag, expiresAt });
    logger.info({ ip: req.ip }, 'admin signed in');
    res.json({ token, username, expiresAt: expiresAt.toISOString() });
  });

  // Everything below this line needs a valid session.
  router.use(limits.admin, async (req, res, next) => {
    const token = bearerToken(req);
    const session = token && isConfigured ? await sessions.findValid(sha256(token), tag) : null;
    if (!session) throw new HttpError(401, 'unauthenticated', 'Sign in to continue');
    req.session = { username: session.username, tokenHash: sha256(token) };
    next();
  });

  const audit = (req, action, target) => logger.info({ admin: req.session.username, action, target }, 'admin action');
  const presentById = async (id) => presentAdminBus(await buses.find(id), config);

  router.get('/session', (req, res) => res.json({ username: req.session.username }));

  router.post('/logout', async (req, res) => {
    await sessions.remove(req.session.tokenHash);
    res.status(204).end();
  });

  router.get('/buses', async (req, res) => {
    const rows = await buses.list({ includePaused: true });
    res.json({ buses: rows.map((row) => presentAdminBus(row, config)) });
  });

  router.post('/buses', async (req, res) => {
    const bus = parse(busCreateSchema, req.body);
    const deviceKey = createDeviceKey();
    await buses.create(bus, deviceKey);
    audit(req, 'bus.create', bus.id);
    await tracking.publishBus(bus.id);
    res.status(201).json({ bus: await presentById(bus.id), deviceKey: deviceKey.key });
  });

  router.put('/buses/:id', async (req, res) => {
    const { id } = req.params;
    if (!(await buses.update(id, parse(busUpdateSchema, req.body)))) throw notFound('Bus');
    audit(req, 'bus.update', id);
    await tracking.publishBus(id);
    res.json({ bus: await presentById(id) });
  });

  router.delete('/buses/:id', async (req, res) => {
    const { id } = req.params;
    if (!(await buses.remove(id))) throw notFound('Bus');
    audit(req, 'bus.delete', id);
    await tracking.publishBus(id);
    res.status(204).end();
  });

  router.post('/buses/:id/device-key', async (req, res) => {
    const { id } = req.params;
    const deviceKey = createDeviceKey();
    if (!(await buses.replaceKey(id, deviceKey))) throw notFound('Bus');
    audit(req, 'bus.replace_key', id);
    res.json({ bus: await presentById(id), deviceKey: deviceKey.key });
  });

  const isSamePlaces = (before, after) =>
    before.length === after.length && before.every((stop, index) => stop.lat === after[index].lat && stop.lng === after[index].lng);

  /** Renaming a stop must not depend on the routing server, so an unchanged road is kept. */
  const roadFor = (stops, current) =>
    current?.path && isSamePlaces(current.stops, stops)
      ? { path: current.path, stopMetres: current.stops.map((stop) => stop.pathMetres) }
      : roads.findRoad(stops);

  router.get('/routes', async (req, res) => res.json({ routes: (await routes.list()).map(presentAdminRoute) }));

  router.post('/routes', async (req, res) => {
    const input = parse(routeCreateSchema, req.body);
    const route = await routes.create(input, await roadFor(input.stops));
    audit(req, 'route.create', route.id);
    await tracking.publishAll();
    res.status(201).json({ route: presentAdminRoute(route) });
  });

  router.put('/routes/:id', async (req, res) => {
    const { id } = req.params;
    const input = { ...parse(routeUpdateSchema, req.body), id };
    const current = await routes.find(id);
    if (!current) throw notFound('Route');
    const route = await routes.update(input, await roadFor(input.stops, current));
    audit(req, 'route.update', id);
    await tracking.publishAll();
    res.json({ route: presentAdminRoute(route) });
  });

  router.delete('/routes/:id', async (req, res) => {
    const { id } = req.params;
    if (!(await routes.remove(id))) throw notFound('Route');
    audit(req, 'route.delete', id);
    await tracking.publishAll();
    res.status(204).end();
  });

  router.get('/monitoring', async (req, res) => {
    const startedAt = performance.now();
    await db.query('SELECT 1');
    res.json({
      uptimeSeconds: Math.round(process.uptime()),
      database: { kind: db.kind, latencyMs: Math.round((performance.now() - startedAt) * 10) / 10 },
      liveViewers: feed.size,
      gpsAccepted: stats.gpsAccepted,
      gpsRejected: stats.gpsRejected,
      yourIp: req.ip,
      messenger: {
        canVerifyWebhook: Boolean(config.VERIFY_TOKEN),
        canReply: Boolean(config.PAGE_ACCESS_TOKEN),
        checksSignatures: Boolean(config.APP_SECRET),
      },
    });
  });

  return router;
}
