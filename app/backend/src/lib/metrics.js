'use strict';

const client = require('prom-client');

const register = new client.Registry();
register.setDefaultLabels({ app: 'hisaab-backend' });
client.collectDefaultMetrics({ register });

const httpRequests = new client.Counter({
  name: 'hisaab_http_requests_total',
  help: 'HTTP requests handled by the API',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

const httpDuration = new client.Histogram({
  name: 'hisaab_http_request_duration_seconds',
  help: 'API latency in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [register],
});

const expensesCreated = new client.Counter({
  name: 'hisaab_expenses_created_total',
  help: 'Expenses recorded through the API',
  labelNames: ['category'],
  registers: [register],
});

const expenseAmount = new client.Counter({
  name: 'hisaab_expense_amount_rupees_total',
  help: 'Total rupees recorded as expenses',
  labelNames: ['category'],
  registers: [register],
});

const groupsCreated = new client.Counter({
  name: 'hisaab_groups_created_total',
  help: 'Groups (khatas) created',
  registers: [register],
});

const dbUp = new client.Gauge({
  name: 'hisaab_db_up',
  help: '1 if the last database health check passed',
  registers: [register],
});

/** Express middleware that records count + latency for every request. */
function httpMetrics(req, res, next) {
  if (req.path === '/metrics') return next();
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    // use the route pattern (/api/groups/:id) not the raw url, to keep label cardinality low.
    // (req.baseUrl is already reset when an error handler answered, so prefix /api ourselves)
    let route = 'unmatched';
    if (req.route) route = req.route.path.startsWith('/api') ? req.route.path : `/api${req.route.path}`;
    const labels = { method: req.method, route, status: String(res.statusCode) };
    httpRequests.inc(labels);
    end(labels);
  });
  return next();
}

module.exports = { register, httpMetrics, expensesCreated, expenseAmount, groupsCreated, dbUp };
