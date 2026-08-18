/* Harvest Trend · รู้ทันราคา — env-gated Sentry browser init.
 *
 * ACTIVE when VITE_SENTRY_DSN is set at build time (Vercel env → Vite).
 * Without it every branch is a no-op: zero overhead, no SDK loaded.
 * Used as the single entry point — called once in main.tsx before render.
 * Edit docs/HARDENING-SETUP.md and docs/DEPLOY-2026-08.md for env setup.
 */
import { init, browserTracingIntegration } from '@sentry/react';

let initialized = false;

/** Call once in main.tsx before createRoot(). No-op when DSN is unset. */
export function initSentry(): void {
  if (initialized) return;
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn) return;
  init({
    dsn,
    environment: import.meta.env.MODE as string || 'production',
    release: import.meta.env.VITE_APP_VERSION as string | undefined,
    /* 10% of transactions — enough to spot hot paths without blowing the
       free-tier 50K spans/mo budget (Hobby plan). */
    tracesSampleRate: 0.1,
    /* Do NOT sample performance in development — it's noisy and free. */
    enabled: import.meta.env.PROD,
    integrations: [
      browserTracingIntegration(),
    ],
  });
  initialized = true;
}
