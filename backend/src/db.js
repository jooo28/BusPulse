import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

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
  const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 10_000 });
  // An idle connection dropped by the host must not crash the process.
  pool.on('error', (error) => logger?.error({ err: error }, 'idle database connection failed'));

  const transaction = async (work) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work({
        query: (text, params) => client.query(text, params),
        exec: (sql) => client.query(sql),
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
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
