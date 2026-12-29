import { STOPS_OF_ROUTE } from './routes.js';

const COLUMNS = `b.*, r.name AS route_name, r.name_bn AS route_name_bn,
  r.origin AS route_origin, r.destination AS route_destination, r.path AS route_path,
  ${STOPS_OF_ROUTE} AS route_stops`;
const FROM = 'FROM buses b LEFT JOIN routes r ON r.id = b.route_id';

export function createBusRepository(db) {
  const one = async (text, params) => (await db.query(text, params)).rows[0] ?? null;

  return {
    async list({ includePaused = false } = {}) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} ${FROM} WHERE b.tracking_enabled OR $1 ORDER BY b.name, b.id`,
        [includePaused],
      );
      return rows;
    },

    find: (id) => one(`SELECT ${COLUMNS} ${FROM} WHERE b.id = $1`, [id]),

    findByKeyHash: (hash) =>
      one('SELECT id, tracking_enabled FROM buses WHERE device_key_hash = $1', [hash]),

    mostRecentlySeen: () =>
      one(`SELECT ${COLUMNS} ${FROM}
        WHERE b.tracking_enabled AND b.last_recorded_at IS NOT NULL
        ORDER BY b.last_recorded_at DESC LIMIT 1`),

    create: (bus, deviceKey) =>
      one(
        `INSERT INTO buses (id, name, plate, aliases, route_id, tracking_enabled, device_key_hash, device_key_hint)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [bus.id, bus.name, bus.plate, bus.aliases, bus.routeId, bus.trackingEnabled, deviceKey.hash, deviceKey.hint],
      ),

    update: (id, bus) =>
      one(
        `UPDATE buses SET name = $2, plate = $3, aliases = $4, tracking_enabled = $6, updated_at = now(),
           tracking_since = CASE WHEN $6 AND NOT tracking_enabled THEN now() ELSE tracking_since END,
           route_direction = CASE WHEN route_id IS NOT DISTINCT FROM $5 THEN route_direction END,
           route_anchor_metres = CASE WHEN route_id IS NOT DISTINCT FROM $5 THEN route_anchor_metres END,
           route_id = $5
         WHERE id = $1 RETURNING id`,
        [id, bus.name, bus.plate, bus.aliases, bus.routeId, bus.trackingEnabled],
      ),

    replaceKey: (id, deviceKey) =>
      one(
        `UPDATE buses SET device_key_hash = $2, device_key_hint = $3, updated_at = now()
         WHERE id = $1 RETURNING id`,
        [id, deviceKey.hash, deviceKey.hint],
      ),

    setDirection: (id, { direction, anchor }) =>
      db.query('UPDATE buses SET route_direction = $2, route_anchor_metres = $3 WHERE id = $1', [id, direction, anchor]),

    remove: (id) => one('DELETE FROM buses WHERE id = $1 RETURNING id', [id]),
  };
}
