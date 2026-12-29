import { Router } from 'express';
import { HttpError } from '../errors.js';
import { looksLikeDeviceKey, sha256 } from '../keys.js';
import { gpsSchema, parse } from '../validation.js';

function readDeviceKey(req) {
  const [scheme, value = ''] = (req.get('authorization') ?? '').split(' ');
  if (/^bearer$/i.test(scheme)) return value;
  if (/^basic$/i.test(scheme)) return Buffer.from(value, 'base64').toString().split(':').slice(1).join(':');
  return req.get('x-device-key') ?? req.query.key ?? req.body?.key;
}

/** GPSLogger "Log to custom URL" endpoint: GET with a query, or POST. */
export function createGpsRouter({ buses, tracking, limits, stats }) {
  const router = Router();

  const authenticate = async (req, res, next) => {
    const key = readDeviceKey(req);
    const device = looksLikeDeviceKey(key) ? await buses.findByKeyHash(sha256(key)) : null;
    if (device) {
      req.device = device;
      return next();
    }
    stats.gpsRejected += 1;
    return limits.gpsRejected(req, res, () => {
      next(new HttpError(401, 'invalid_device_key', 'Missing or invalid device key. Copy the GPSLogger URL from the admin panel.'));
    });
  };

  const receive = async (req, res) => {
    const fix = parse(gpsSchema, { ...req.query, ...req.body });
    if (fix.bus && fix.bus !== req.device.id) {
      throw new HttpError(403, 'wrong_bus', 'This device key belongs to a different bus');
    }
    if (!req.device.tracking_enabled) {
      throw new HttpError(403, 'tracking_paused', 'Tracking is paused for this bus');
    }
    const saved = await tracking.record(req.device.id, fix);
    if (!saved.isStored) {
      // A success status, because GPSLogger would keep resending after an error.
      return res.json({ status: 'ignored', bus: req.device.id, latest: false, reason: 'recorded_while_paused' });
    }
    stats.gpsAccepted += 1;
    return res.json({
      status: 'ok',
      bus: req.device.id,
      latest: saved.isLatest,
      location: { lat: fix.lat, lng: fix.lng, speed: fix.speedKmh ?? 0, timestamp: saved.recordedAt.toISOString() },
    });
  };

  router.route('/gps').get(authenticate, limits.gps, receive).post(authenticate, limits.gps, receive);
  return router;
}
