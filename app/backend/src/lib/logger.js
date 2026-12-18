'use strict';

// Structured one-line JSON logs: easy to read with `kubectl logs` and easy to ship to Loki/ELK later.
function log(level, msg, extra = {}) {
  if (process.env.NODE_ENV === 'test') return;
  const line = { ts: new Date().toISOString(), level, msg, ...extra };
  (level === 'error' ? console.error : console.log)(JSON.stringify(line));
}

module.exports = {
  info: (msg, extra) => log('info', msg, extra),
  warn: (msg, extra) => log('warn', msg, extra),
  error: (msg, extra) => log('error', msg, extra),
};
