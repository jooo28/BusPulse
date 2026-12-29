import { fileURLToPath } from 'node:url';
import express, { Router } from 'express';
import { trackingStatus } from '../services/presenter.js';

const PUBLIC_DIR = fileURLToPath(new URL('../../public', import.meta.url));

/** Service pages: status at `/` and the passenger page at `/track`. */
export function createSiteRouter({ config, db, buses, trackingUrl, limits }) {
  const router = Router();

  router.get('/health', (req, res) => res.json({ status: 'ok' }));

  router.get('/health/ready', limits.public, async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', database: 'ok' });
    } catch {
      res.status(503).json({ status: 'error', database: 'unreachable' });
    }
  });

  router.get('/', limits.public, async (req, res) => {
    const row = await buses.mostRecentlySeen();
    res.json({
      status: 'BUSPULSE is running',
      location: row ? `${row.last_lat}, ${row.last_lng}` : 'No location yet',
      speed: row?.last_speed_kmh ?? 0,
      lastUpdate: row?.last_recorded_at.toISOString() ?? 'Never',
      tracking: row ? trackingStatus(row, config) : 'waiting',
    });
  });

  // Links already shared with passengers keep working and lead to the new app.
  router.get('/track', (req, res) => {
    const bus = typeof req.query.bus === 'string' ? req.query.bus : undefined;
    if (config.FRONTEND_URL) return res.redirect(302, bus ? trackingUrl(bus) : `${config.FRONTEND_URL}/live`);
    return res.sendFile('track.html', { root: PUBLIC_DIR });
  });
  router.use('/track-assets', express.static(PUBLIC_DIR, { index: false, maxAge: '1h' }));

  return router;
}
