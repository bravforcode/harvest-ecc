-- Harvest Trend — per-subscription re-alert frequency (2026-08-17)
--
-- sendPushes previously used ONE global cooldown (_internals.minIntervalMs,
-- 20h) for every subscription. This lets each subscription pick its own
-- re-alert cadence: 'daily' (default, ~1 re-alert per day — keeps the 20h
-- margin so a slightly-jittered daily cron still fires) or 'weekly' (~1
-- re-alert per week — 7 days minus a 4h jitter margin, matching the daily
-- margin philosophy). sendPushes maps the stored value to a per-sub cooldown
-- instead of the shared default.

alter table public.push_subs
  add column if not exists re_alert_interval text not null default 'daily';

-- PostgreSQL does NOT support ADD CONSTRAINT IF NOT EXISTS — guard with a
-- DO block so re-running the file is idempotent like the ADD COLUMN above.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'push_subs_re_alert_interval_check') then
    alter table public.push_subs add constraint push_subs_re_alert_interval_check
      check (re_alert_interval in ('daily', 'weekly'));
  end if;
end
$$;

comment on column public.push_subs.re_alert_interval is
  'How often this subscription re-alerts while the price stays above its '
  'threshold: ''daily'' (default) or ''weekly''. sendPushes uses this per-sub '
  'cooldown instead of the shared minIntervalMs default. The client edits it '
  'from the /watch panel (setMyPushInterval).';
