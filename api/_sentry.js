/* Harvest Trend · รู้ทันราคา — env-gated Sentry server init.
   No SENTRY_DSN → no-op. Wrap handlers with captureError for context. */
'use strict';
let client = null;

function initSentry(){
  if (client) return client;
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    const Sentry = require('@sentry/node');
    Sentry.init({ dsn, environment: process.env.VERCEL_ENV || 'production', tracesSampleRate: 0.1 });
    client = Sentry;
  } catch { client = null; }
  return client;
}

function captureError(err, ctx){
  const s = initSentry();
  if (!s || !err) return;
  try { s.captureException(err, { extra: ctx || {} }); } catch { /* noop */ }
}

module.exports = { initSentry, captureError };
