import { rateLimit } from 'express-rate-limit';

const MINUTE = 60_000;

const limiter = (options) =>
  rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) =>
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many requests. Try again shortly.' } }),
    ...options,
  });

export const createRateLimits = () => ({
  // Generous: many passengers share one address behind mobile carrier NAT.
  public: limiter({ windowMs: MINUTE, limit: 300 }),
  admin: limiter({ windowMs: MINUTE, limit: 300 }),
  webhook: limiter({ windowMs: MINUTE, limit: 1200 }),
  login: limiter({ windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true }),
  // Counted per bus after the key is accepted; leaves room for offline backlogs.
  gps: limiter({ windowMs: MINUTE, limit: 240, keyGenerator: (req) => req.device.id }),
  // Applied only to rejected keys, so bad traffic cannot block a real driver.
  gpsRejected: limiter({ windowMs: MINUTE, limit: 30 }),
});
