-- Harvest Trend — periodic push alerts (2026-08-17)
--
-- Replaces one-shot semantics: previously sendPushes cleared threshold_price
-- after a successful send (alert exactly once when a target was crossed).
-- Now the threshold is KEPT and last_sent_at records when it last fired, so
-- later cron runs re-alert while the price stays above the threshold (at most
-- once per _internals.minIntervalMs — see api/push.js sendPushes).

alter table public.push_subs
  add column if not exists last_sent_at timestamptz;

comment on column public.push_subs.last_sent_at is
  'When this subscription last fired a periodic alert. NULL = never sent yet. '
  'sendPushes skips a sub until minIntervalMs has passed since this stamp, so '
  'the threshold is kept and re-alerts continue while the price stays above it.';
