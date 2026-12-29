import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { HttpError, toHttpError } from './errors.js';
import { createAdminRouter } from './http/admin-router.js';
import { createGpsRouter } from './http/gps-router.js';
import { createPublicRouter } from './http/public-router.js';
import { createRateLimits } from './http/rate-limits.js';
import { createSiteRouter } from './http/site-router.js';
import { createWebhookRouter } from './http/webhook-router.js';
import { redactUrl } from './logger.js';
import { createBusRepository } from './repositories/buses.js';
import { createPlaceRepository } from './repositories/places.js';
import { createPositionRepository } from './repositories/positions.js';
import { createRouteRepository } from './repositories/routes.js';
import { createSessionRepository } from './repositories/sessions.js';
import { createGeocoder } from './services/geocoder.js';
import { createLiveFeed } from './services/live-feed.js';
import { createMessengerBot } from './services/messenger/bot.js';
import { createRoadRouter } from './services/road-router.js';
import { createTracking } from './services/tracking.js';

export function createApp({ config, db, logger }) {
  const buses = createBusRepository(db);
  const routes = createRouteRepository(db);
  const positions = createPositionRepository(db);
  const sessions = createSessionRepository(db);
  const feed = createLiveFeed();
  const limits = createRateLimits();
  const stats = { gpsAccepted: 0, gpsRejected: 0 };
  const geocoder = createGeocoder({ config, places: createPlaceRepository(db), logger });
  const tracking = createTracking({ config, buses, routes, positions, sessions, feed, logger });
  const roads = createRoadRouter({ config, logger });
  const trackingUrl = (busId) => config.FRONTEND_URL && `${config.FRONTEND_URL}/bus/${encodeURIComponent(busId)}`;
  const bot = createMessengerBot({ config, buses, geocoder, trackingUrl, logger });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url.startsWith('/health') },
      customLogLevel: (req, res, error) => (error || res.statusCode >= 500 ? 'error' : 'info'),
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: redactUrl(req.url) }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // Upgrading to https would break the page on a plain http development server.
      ...(!config.isProduction && { contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }),
    }),
  );
  app.use(cors({ origin: config.corsOrigins, maxAge: 600 }));
  app.use(express.json({ limit: '100kb', verify: (req, res, buffer) => { req.rawBody = buffer; } }));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  app.use(createSiteRouter({ config, db, buses, trackingUrl, limits }));
  app.use(createGpsRouter({ buses, tracking, limits, stats }));
  app.use(createWebhookRouter({ config, bot, limits, logger }));
  app.use('/api/admin', createAdminRouter({ config, db, buses, routes, roads, sessions, tracking, feed, limits, stats, logger }));
  app.use('/api', createPublicRouter({ config, buses, routes, positions, tracking, geocoder, feed, limits }));

  app.use((req, res, next) => next(new HttpError(404, 'not_found', 'No such endpoint')));
  // Express recognises error handlers by their four parameters.
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    const httpError = toHttpError(error);
    if (httpError.status >= 500) req.log.error({ err: error }, 'request failed');
    if (res.headersSent) return res.end();
    return res.status(httpError.status).json({
      error: { code: httpError.code, message: httpError.message, details: httpError.details },
    });
  });

  const stopCleanup = tracking.startCleanup();
  return {
    app,
    close() {
      stopCleanup();
      feed.close();
    },
  };
}
