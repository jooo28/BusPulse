export function createSessionRepository(db) {
  return {
    create: (session) =>
      db.query(
        `INSERT INTO admin_sessions (token_hash, username, credential_tag, expires_at) VALUES ($1, $2, $3, $4)`,
        [session.tokenHash, session.username, session.credentialTag, session.expiresAt],
      ),
    async findValid(tokenHash, credentialTag) {
      const { rows } = await db.query(
        `SELECT username, expires_at FROM admin_sessions
         WHERE token_hash = $1 AND credential_tag = $2 AND expires_at > now()`,
        [tokenHash, credentialTag],
      );
      return rows[0] ?? null;
    },
    remove: (tokenHash) => db.query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]),
    removeExpired: () => db.query('DELETE FROM admin_sessions WHERE expires_at <= now()'),
  };
}
