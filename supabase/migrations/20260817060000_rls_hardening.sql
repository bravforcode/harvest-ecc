-- Harvest Trend — production hardening: FORCE RLS + policy-column indexes (2026-08-17)
--
-- Why FORCE RLS:
--   `enable row level security` protects against the *anon/authenticated*
--   Postgres roles, but the table OWNER bypasses RLS by default. `force row
--   level security` closes that: even the owner (and any role that would
--   otherwise bypass) is subject to the policies, so a future table-owner
--   mistake (e.g. an UPDATE run as the postgres role) can't silently edit
--   farmer reports. Service-role API calls still work — Supabase's service
--   role has BYPASSRLS, which FORCE RLS does not revoke.
--
-- Policy-column indexes: the SELECT/UPDATE/DELETE policies filter by
-- auth.uid() = user_id / line_sub, so those columns need indexes to avoid
-- sequential scans as rows grow.

-- 1) price_reports — append-only farmer reports (public read, own-row insert)
alter table public.price_reports force row level security;

-- the insert policy checks user_id (auth.uid() = user_id); index it
create index if not exists price_reports_user_id_idx on public.price_reports (user_id);

-- 2) push_subs — per-user subscription rows (SELECT/UPDATE/DELETE by user_id)
alter table public.push_subs force row level security;
-- push_subs_user_id_idx already exists (migration 20260817020000)

-- push_subs policies: restrict to authenticated only. The app signs clients in
-- anonymously (supabase.auth.signInAnonymously → real auth.users rows with the
-- `authenticated` role), so `to anon, authenticated` from migration 0200 grants
-- the bare anon role nothing it can use (auth.uid() is NULL without a session) —
-- but closing the grant is the hardening contract: anon cannot own push subs.
alter policy "push_subs_select_own" on public.push_subs to authenticated;
alter policy "push_subs_update_own" on public.push_subs to authenticated;
alter policy "push_subs_delete_own" on public.push_subs to authenticated;

-- 3) watchlists — LINE-sub keyed server sync (never client-read; RLS deny-all)
alter table public.watchlists force row level security;
-- line_sub is the primary key — already indexed

-- 4) analytics_events — server-write only, RLS deny-all for clients
alter table public.analytics_events force row level security;
-- analytics_events_created_idx already exists (migration 20260817000000)

-- NOTE (views): no views exist yet. If one is added later, set
--   alter view <name> set (security_invoker = true);
-- so the view evaluates policies as the CALLING user, not the view owner
-- (otherwise the owner's RLS bypass silently widens access).
