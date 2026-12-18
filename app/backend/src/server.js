'use strict';

const { createApp } = require('./app');
const { createPgRepo } = require('./repo/pgRepo');
const log = require('./lib/logger');

const PORT = Number(process.env.PORT || 5000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const repo = createPgRepo();

  // The database pod may start after us, so retry the migration instead of crashing.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await repo.migrate();
      log.info('database schema ready', { attempt });
      break;
    } catch (err) {
      if (attempt >= 30) throw err;
      log.warn('database not ready, retrying', { attempt, err: err.message });
      await sleep(2000);
    }
  }

  const server = createApp({ repo }).listen(PORT, () => {
    log.info('hisaab-backend listening', { port: PORT, version: process.env.APP_VERSION || 'dev' });
  });

  // Graceful shutdown so rolling updates in Kubernetes don't drop requests.
  const shutdown = (signal) => {
    log.info('shutting down', { signal });
    server.close(() => repo.pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  log.error('fatal startup error', { err: err.message });
  process.exit(1);
});
