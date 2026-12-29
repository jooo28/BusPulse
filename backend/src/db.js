import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/** Enforced by the client: connection poolers such as Neon's can refuse a server-side statement_timeout. */
const QUERY_TIMEOUT_MS = 30_000;
const MIGRATION_TIMEOUT_MS = 10 * 60_000;

const LOCAL_DATA_DIR = fileURLToPath(new URL('../.data', import.meta.url));

/**
 * Two drivers behind one interface: PostgreSQL for real use, and embedded
 * PGlite so the project runs and tests without installing a database.
 */
export async function createDatabase(url, logger) {
  if (!url) return createEmbedded(LOCAL_DATA_DIR);
  if (url === 'memory://') return createEmbedded(undefined);
  return createPostgres(url, logger);
}

function createPostgres(connectionString, logger) {
  const pool = new pg.Pool({
    connectionString, max: 10, connectionTimeoutMillis: 10_000, query_timeout: QUERY_TIMEOUT_MS,
  });
  // An idle connection dropped by the host must not crash the process.
  pool.on('error', (error) => logger?.error({ err: error }, 'idle database connection failed'));

  const transaction = async (work) => {
    const client = await pool.connect();
    let brokenBy;
    try {
      await client.query('BEGIN');
      const result = await work({
        query: (text, params) => client.query(text, params),
        exec: (sql) => client.query({ text: sql, query_timeout: MIGRATION_TIMEOUT_MS }),
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch((rollbackError) => { brokenBy = rollbackError; });
      throw error;
    } finally {
      // A connection that could not roll back is closed, not returned to the pool.
      client.release(brokenBy);
    }
  };

  return {
    kind: 'postgres',
    query: (text, params) => pool.query(text, params),
    transaction,
    close: () => pool.end(),
  };
}

async function createEmbedded(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const lite = await PGlite.create(dataDir);
  return {
    kind: 'embedded',
    query: (text, params) => lite.query(text, params),
    transaction: (work) => lite.transaction(work),
    close: () => lite.close(),
  };
}
