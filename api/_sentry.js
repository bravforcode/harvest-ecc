/* Harvest Trend · รู้ทันราคา — server-side Sentry error monitoring (env-gated)
 *
 * ACTIVE when SENTRY_DSN is set in the Vercel runtime env.
 * Without it every function is a no-op: zero overhead, no SDK loaded.
 * Used by api/prices.js, api/weather.js, api/line-webhook.js.
 */
'use strict';

let _sentry = null;

function getSentry() {
  if (_sentry) return _sentry;
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    const Sentry = require('@sentry/node');
    Sentry.init({
      dsn,
      environment: process.env.VERCEL_ENV || 'production',
      release: process.env.VERCEL_GIT_COMMIT_SHA || undefined,
      /* 10% sample rate — free tier 5K errors/mo is plenty */
      tracesSampleRate: 0.1,
    });
    _sentry = Sentry;
    return _sentry;
  } catch {
    return null;
  }
}

/** Capture an exception to Sentry. No-op when SENTRY_DSN is unset.
 *  Async: flushes before the serverless function tears down so the event
 *  actually reaches Sentry (fire-and-forget would silently vanish). */
async function captureError(err, context) {
  const Sentry = getSentry();
  if (!Sentry) return;
  try {
    Sentry.captureException(err, { extra: context });
    await Sentry.flush(2000);
  } catch { /* never throw from error reporting */ }
}

module.exports = { captureError, getSentry };
