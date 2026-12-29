import { createHmac } from 'node:crypto';
import { Router } from 'express';
import { safeEqual } from '../keys.js';

const eventsIn = (body) =>
  (Array.isArray(body.entry) ? body.entry : []).flatMap((entry) =>
    Array.isArray(entry?.messaging) ? entry.messaging : [],
  );

export function createWebhookRouter({ config, bot, limits, logger }) {
  const router = Router();
  router.use('/webhook', limits.webhook);

  router.get('/webhook', (req, res) => {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (!config.VERIFY_TOKEN) logger.warn('VERIFY_TOKEN is not set, so webhook verification always fails');
    if (mode === 'subscribe' && config.VERIFY_TOKEN && safeEqual(token, config.VERIFY_TOKEN)) {
      logger.info('webhook verified');
      // text/plain: the challenge is echoed input and must never render as HTML.
      return res.status(200).type('text/plain').send(String(challenge ?? ''));
    }
    return res.sendStatus(403);
  });

  const hasValidSignature = (req) => {
    if (!config.APP_SECRET) return !config.isProduction; // unsigned events are for local development only
    const expected = `sha256=${createHmac('sha256', config.APP_SECRET).update(req.rawBody ?? '').digest('hex')}`;
    return safeEqual(req.get('x-hub-signature-256') ?? '', expected);
  };

  router.post('/webhook', (req, res) => {
    if (!hasValidSignature(req)) {
      logger.warn({ ip: req.ip }, 'webhook signature rejected');
      return res.sendStatus(403);
    }
    if (req.body?.object !== 'page') return res.sendStatus(404);
    // Answer first: Meta retries and eventually unsubscribes slow webhooks.
    res.status(200).send('EVENT_RECEIVED');
    eventsIn(req.body).forEach((event) => {
      bot.handleEvent(event).catch((error) => logger.error({ err: error }, 'webhook event failed'));
    });
  });

  return router;
}
