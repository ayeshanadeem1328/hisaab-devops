'use strict';

const os = require('os');
const express = require('express');
const { groupsRouter } = require('./routes/groups');
const { register, httpMetrics, dbUp } = require('./lib/metrics');
const log = require('./lib/logger');

function createApp({ repo }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(httpMetrics);

  // Liveness: process is up. Readiness: process can reach the database.
  app.get('/api/health/live', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/health', async (req, res) => {
    try {
      await repo.ping();
      dbUp.set(1);
      res.json({ status: 'ok', db: 'up' });
    } catch (err) {
      dbUp.set(0);
      log.error('db health check failed', { err: err.message });
      res.status(503).json({ status: 'degraded', db: 'down' });
    }
  });

  // Shown in the UI footer: proves which build + which pod served the request.
  app.get('/api/version', (req, res) => {
    res.json({
      version: process.env.APP_VERSION || 'dev',
      commit: process.env.GIT_COMMIT || 'local',
      pod: os.hostname(),
    });
  });

  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  });

  app.use('/api', groupsRouter(repo));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
    const status = err.status || 500;
    if (status >= 500) log.error('unhandled error', { err: err.message, path: req.path });
    return res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
  });

  return app;
}

module.exports = { createApp };
