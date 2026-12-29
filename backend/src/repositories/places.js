export function createPlaceRepository(db) {
  return {
    async find(cell, lang) {
      const { rows } = await db.query(
        `SELECT name FROM place_cache
         WHERE cell = $1 AND lang = $2 AND fetched_at > now() - interval '90 days'`,
        [cell, lang],
      );
      return rows[0] ?? null;
    },
    save: (cell, lang, name) =>
      db.query(
        `INSERT INTO place_cache (cell, lang, name) VALUES ($1, $2, $3)
         ON CONFLICT (cell, lang) DO UPDATE SET name = EXCLUDED.name, fetched_at = now()`,
        [cell, lang, name],
      ),
  };
}
