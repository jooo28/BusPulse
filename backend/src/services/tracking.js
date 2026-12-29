import { presentBus } from './presenter.js';
import { metresAlong, trackDirection } from './route-geometry.js';

const HOUR_MS = 3_600_000;

export function createTracking({ config, buses, routes, positions, sessions, feed, logger }) {
  const publishBus = async (id) => {
    const row = await buses.find(id);
    if (row?.tracking_enabled) feed.publish('update', presentBus(row, config));
    else feed.publish('remove', { id });
  };

  /** Compares the new fix with the furthest point reached before it. */
  const updateDirection = async (before, fix, recordedAt) => {
    if (!before.route_path) return;
    const known = { direction: before.route_direction, anchor: before.route_anchor_metres };
    const next = trackDirection(known, metresAlong(before.route_path, fix), recordedAt - before.last_recorded_at);
    if (next.direction !== known.direction || next.anchor !== known.anchor) await buses.setDirection(before.id, next);
  };

  const snapshot = async () => ({
    serverTime: new Date().toISOString(),
    onlineSeconds: config.ONLINE_SECONDS,
    offlineSeconds: config.OFFLINE_SECONDS,
    routesVersion: await routes.version(),
    buses: (await buses.list()).map((row) => presentBus(row, config)),
  });

  return {
    snapshot,
    publishBus,
    async publishAll() {
      feed.publish('snapshot', await snapshot());
    },
    async record(busId, fix) {
      const receivedAt = new Date();
      // A phone clock running fast must not make a location look fresh for longer.
      const recordedAt = fix.recordedAt && fix.recordedAt < receivedAt ? fix.recordedAt : receivedAt;
      const before = await buses.find(busId);
      const { isStored, isLatest } = await positions.record(busId, { ...fix, recordedAt, receivedAt });
      if (isLatest) {
        await updateDirection(before, fix, recordedAt);
        await publishBus(busId);
      }
      return { isStored, isLatest, recordedAt };
    },
    startCleanup() {
      const run = async () => {
        try {
          await positions.deleteBefore(new Date(Date.now() - config.POSITION_RETENTION_DAYS * 24 * HOUR_MS));
          await sessions.removeExpired();
        } catch (error) {
          logger.error({ err: error }, 'cleanup failed');
        }
      };
      run();
      const timer = setInterval(run, HOUR_MS);
      return () => clearInterval(timer);
    },
  };
}
