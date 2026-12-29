const MAX_HISTORY_POINTS = 1500;
/** A vaguer fix, such as one from a mobile mast, is stored but never shown as the bus's place. */
const MAX_SHOWN_ACCURACY_M = 500;
const IS_SHOWN = `(accuracy_m IS NULL OR accuracy_m <= ${MAX_SHOWN_ACCURACY_M})`;

export function createPositionRepository(db) {
  return {
    /**
     * Stores a fix and moves the bus only when the fix is the newest one, so a
     * phone uploading its offline backlog never drags the marker backwards.
     * Nothing recorded while tracking was paused is stored, however late it arrives.
     */
    record: (busId, fix) =>
      db.transaction(async (tx) => {
        // The lock makes a pause that arrives at the same moment wait, or win.
        const { rows: [bus] } = await tx.query(
          `SELECT tracking_enabled AND (tracking_since IS NULL OR tracking_since <= $2) AS is_wanted
           FROM buses WHERE id = $1 FOR NO KEY UPDATE`,
          [busId, fix.recordedAt],
        );
        if (!bus?.is_wanted) return { isStored: false, isLatest: false };
        await tx.query(
          `INSERT INTO positions (bus_id, lat, lng, speed_kmh, heading, accuracy_m, recorded_at, received_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (bus_id, recorded_at) DO NOTHING`,
          [busId, fix.lat, fix.lng, fix.speedKmh, fix.heading, fix.accuracyM, fix.recordedAt, fix.receivedAt],
        );
        if (fix.accuracyM > MAX_SHOWN_ACCURACY_M) return { isStored: true, isLatest: false };
        const { rows } = await tx.query(
          `UPDATE buses SET last_lat = $2, last_lng = $3, last_speed_kmh = $4, last_heading = $5,
             last_accuracy_m = $6, last_battery = $7, last_recorded_at = $8, last_received_at = $9
           WHERE id = $1 AND (last_recorded_at IS NULL OR last_recorded_at < $8) RETURNING id`,
          [busId, fix.lat, fix.lng, fix.speedKmh, fix.heading, fix.accuracyM, fix.battery, fix.recordedAt, fix.receivedAt],
        );
        return { isStored: true, isLatest: rows.length > 0 };
      }),

    async history(busId, since) {
      const { rows } = await db.query(
        `SELECT lat, lng, speed_kmh, recorded_at FROM positions
         WHERE bus_id = $1 AND recorded_at >= $2 AND ${IS_SHOWN} ORDER BY recorded_at DESC LIMIT ${MAX_HISTORY_POINTS}`,
        [busId, since],
      );
      return rows.reverse();
    },

    async recent(limit) {
      const { rows } = await db.query(
        `SELECT p.bus_id, b.name, p.lat, p.lng, p.speed_kmh, p.recorded_at
         FROM positions p JOIN buses b ON b.id = p.bus_id
         WHERE b.tracking_enabled AND ${IS_SHOWN} ORDER BY p.recorded_at DESC LIMIT $1`,
        [limit],
      );
      return rows;
    },

    async countSince(since) {
      const { rows } = await db.query(
        `SELECT count(*)::int AS total FROM positions p JOIN buses b ON b.id = p.bus_id
         WHERE b.tracking_enabled AND p.recorded_at >= $1`,
        [since],
      );
      return rows[0].total;
    },

    /** Updates and average speed per bus and minute; age 0 is the minute that ends now. */
    async activity(now, minutes) {
      const { rows } = await db.query(
        `SELECT p.bus_id, floor(extract(epoch FROM ($1::timestamptz - p.recorded_at)) / 60)::int AS age,
           count(*)::int AS updates, avg(p.speed_kmh)::float8 AS speed_kmh
         FROM positions p JOIN buses b ON b.id = p.bus_id
         WHERE b.tracking_enabled AND p.recorded_at > $2 AND p.recorded_at <= $1
         GROUP BY p.bus_id, age ORDER BY p.bus_id, age DESC`,
        [now, new Date(now.getTime() - minutes * 60_000)],
      );
      return rows;
    },

    deleteBefore: (cutoff) => db.query('DELETE FROM positions WHERE recorded_at < $1', [cutoff]),
  };
}
