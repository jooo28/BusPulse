import { createApp } from './app.js';
import { loadConfigFromEnvironment } from './config.js';
import { createDatabase } from './db.js';
import { createLogger } from './logger.js';
import { migrate } from './migrate.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start() {
  const config = loadConfigFromEnvironment();
  const logger = createLogger(config);
  const db = await createDatabase(config.DATABASE_URL, logger);
  await migrate(db, logger);

  if (db.kind === 'embedded') logger.warn('DATABASE_URL is not set; using the embedded development database');
  if (!config.ADMIN_PASSWORD) logger.warn('ADMIN_PASSWORD is not set; the admin panel is disabled');

  const { app, close } = createApp({ config, db, logger });
  const server = app.listen(config.PORT, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'could not start listening');
      process.exit(1);
    }
    logger.info({ port: server.address().port }, 'BUSPULSE is running');
  });

  let isStopping = false;
  const stop = (signal) => {
    if (isStopping) return;
    isStopping = true;
    logger.info({ signal }, 'shutting down');
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    close();
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
