/* Harvest Trend · รู้ทันราคา — env-gated Sentry browser init.
   No DSN → no-op (dev/CI). DSN via VITE_SENTRY_DSN (public, safe in bundle). */
import * as Sentry from '@sentry/browser';

let initialized = false;

export function initSentry(): void {
  if (initialized) return;
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE || 'production',
    tracesSampleRate: 0.1,
  });
  initialized = true;
}
