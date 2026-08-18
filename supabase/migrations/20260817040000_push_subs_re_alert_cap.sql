-- Harvest Trend — cap periodic re-alerts (2026-08-17)
--
-- Periodic alerts (see 20260817030000_push_subs_periodic.sql) re-alert at most
-- once per _internals.minIntervalMs while the price stays above the threshold.
-- During a long price run that means one notification per day indefinitely —
-- annoying. This adds re_alert_count so sendPushes can stop after a bounded
-- number of alerts per above-threshold period (default _internals.maxReAlerts
-- = 3), and reset the counter once the price drops back below the threshold.

alter table public.push_subs
  add column if not exists re_alert_count integer not null default 0;

comment on column public.push_subs.re_alert_count is
  'How many alerts have fired in the current above-threshold period. sendPushes '
  'skips a sub once re_alert_count reaches _internals.maxReAlerts (default 3), '
  'and resets it to 0 when the price drops back below the threshold, so the '
  'next crossing gets a fresh budget. A user edits their threshold via the '
  'client (setMyPushThreshold) which also resets this count.';
