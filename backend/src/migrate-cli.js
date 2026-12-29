import { loadConfigFromEnvironment } from './config.js';
import { createDatabase } from './db.js';
import { createLogger } from './logger.js';
import { migrate } from './migrate.js';

const config = loadConfigFromEnvironment();
const logger = createLogger(config);
const db = await createDatabase(config.DATABASE_URL, logger);
try {
  const applied = await migrate(db, logger);
  logger.info({ applied: applied.length }, 'database is up to date');
} finally {
  await db.close();
}
