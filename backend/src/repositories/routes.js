/** The stops of route r, in order, as JSON. Shared by every query that shows a route. */
export const STOPS_OF_ROUTE = `(SELECT coalesce(json_agg(json_build_object(
    'id', s.id, 'name', s.name, 'nameBn', s.name_bn, 'lat', s.lat, 'lng', s.lng, 'pathMetres', s.path_metres
  ) ORDER BY s.position), '[]'::json) FROM route_stops s WHERE s.route_id = r.id)`;

const SELECT_ROUTE = `SELECT r.*, ${STOPS_OF_ROUTE} AS stops,
  (SELECT count(*)::int FROM buses b WHERE b.route_id = r.id) AS bus_count FROM routes r`;

export function createRouteRepository(db) {
  const find = async (id, source = db) => (await source.query(`${SELECT_ROUTE} WHERE r.id = $1`, [id])).rows[0] ?? null;
  const values = (route, road) => [
    route.id, route.name, route.nameBn, route.origin, route.destination, road && JSON.stringify(road.path),
  ];

  /** Known stops are updated in place so their IDs last; the rest are added or removed. */
  async function saveStops(tx, { id: routeId, stops }, road) {
    const { rows } = await tx.query('SELECT id FROM route_stops WHERE route_id = $1', [routeId]);
    const removed = new Set(rows.map((row) => Number(row.id)));
    for (const [index, stop] of stops.entries()) {
      const fields = [routeId, index + 1, stop.name, stop.nameBn, stop.lat, stop.lng, road?.stopMetres[index] ?? null];
      if (removed.delete(stop.id)) {
        await tx.query(
          `UPDATE route_stops SET position = $2, name = $3, name_bn = $4, lat = $5, lng = $6, path_metres = $7
           WHERE route_id = $1 AND id = $8`,
          [...fields, stop.id],
        );
      } else {
        await tx.query(
          `INSERT INTO route_stops (route_id, position, name, name_bn, lat, lng, path_metres)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          fields,
        );
      }
    }
    for (const id of removed) await tx.query('DELETE FROM route_stops WHERE id = $1', [id]);
  }

  return {
    find,
    async list() {
      return (await db.query(`${SELECT_ROUTE} ORDER BY r.name, r.id`)).rows;
    },
    /** Changes whenever any route does, so clients know when to fetch them again. */
    async version() {
      const { rows } = await db.query('SELECT count(*)::int AS total, max(updated_at) AS latest FROM routes');
      return `${rows[0].total}-${rows[0].latest?.getTime() ?? 0}`;
    },
    create: (route, road) =>
      db.transaction(async (tx) => {
        await tx.query(
          'INSERT INTO routes (id, name, name_bn, origin, destination, path) VALUES ($1, $2, $3, $4, $5, $6::jsonb)',
          values(route, road),
        );
        await saveStops(tx, route, road);
        return find(route.id, tx);
      }),
    update: (route, road) =>
      db.transaction(async (tx) => {
        await tx.query(
          `UPDATE routes SET name = $2, name_bn = $3, origin = $4, destination = $5, path = $6::jsonb, updated_at = now()
           WHERE id = $1`,
          values(route, road),
        );
        await saveStops(tx, route, road);
        // Distances along the old road mean nothing on a new one.
        await tx.query('UPDATE buses SET route_direction = NULL, route_anchor_metres = NULL WHERE route_id = $1', [route.id]);
        return find(route.id, tx);
      }),
    async remove(id) {
      return (await db.query('DELETE FROM routes WHERE id = $1 RETURNING id', [id])).rows[0] ?? null;
    },
  };
}
